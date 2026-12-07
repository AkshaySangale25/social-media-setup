# CreatorHub – how the project works

This guide explains the project from the top down: how a request travels through the code,
what each folder does, how every feature works, and why it was built that way.
Read it with the code open next to it.

---

## 1. The big picture

CreatorHub is a small version of a creator platform like Fahdu:

- A **creator** uploads photo posts. Each post is either **free** or **subscribers only**.
- A **fan** follows creators for free, and **subscribes** (pays monthly) to unlock locked posts.
- Money moves through **wallets**: the fan pays from their wallet, the creator earns into theirs.
- Fans and creators **chat in real time**, and everyone gets **live notifications**.

There is no frontend. You test everything with **Postman** and a small **Socket.io test page**.

---

## 2. How one request travels through the code

Example: a fan likes a post, `POST /api/posts/:id/like`.

```
server.js        starts the HTTP server (Express + Socket.io on one port)
   ↓
app.js           helmet, cors, express.json, morgan → finds the route group "/api/posts"
   ↓
routes/postRoutes.js
   protect       middleware/auth.js reads the JWT and loads req.user (else 401)
   [validId]     express-validator checks the id looks like a MongoDB id
   validate      middleware/validate.js returns 422 if any rule failed
   ↓
controllers/postController.js → likePost
   1. load the post and check the fan may see it (services/accessService.js)
   2. create a Like row (unique index stops double likes)
   3. +1 on Post.likesCount in MongoDB and on the Redis counter
   4. notify the creator (services/notificationService.js → saved + pushed over Socket.io)
   ↓
JSON response   { success: true, data: { likesCount: 12 } }

Any error thrown on the way → asyncHandler → middleware/errorHandler.js → clean JSON error
```

**Why this layering?**

| Layer | Job | Rule |
| --- | --- | --- |
| routes | URL, middleware order, validation rules | no logic |
| controllers | read `req`, call services, send `res` | thin |
| services | business rules (money, access, cache, chat) | reusable by REST and Socket.io |
| models | data shape, indexes, small helpers | no HTTP |

Chat is a good example: `chatService.sendMessage` is used both by the REST route and by the
`chat:send` socket event, so the rules live in one place.

---

## 3. Folder by folder

### `src/config/`
- **env.js** reads `.env` once, checks the required values exist, and exports them. Money limits are converted to paise here.
- **db.js** connects Mongoose to MongoDB.
- **redis.js** creates one shared Redis connection (ioredis) and a `deleteByPattern` helper that uses `SCAN` (never `KEYS`, which blocks Redis on big data).
- **mailer.js** sets up Nodemailer. Without SMTP settings it uses `jsonTransport`, which just prints the email, so the app runs without a mail server. Email errors are logged, never thrown, so a mail problem cannot break signup.

### `src/models/` (MongoDB collections)

| Model | Important fields | Indexes and why |
| --- | --- | --- |
| User | name, username, email, password (hidden), role, subscriptionPrice, counters | unique email and username |
| Wallet | user, balance (paise) | unique user → one wallet per user |
| Transaction | user, type, direction, amount, status, balanceAfter, idempotencyKey | (user, createdAt) for history; unique (user, idempotencyKey) for safe retries |
| Subscription | fan, creator, expiresAt, lastPricePaid, totalPaid | unique (fan, creator); (creator, expiresAt) for subscriber lists |
| Post | creator, caption, mediaUrl, visibility, likesCount, commentsCount | (creator, createdAt) for feed and profile |
| Like | post, user | unique (post, user) → one like per user |
| Comment | post, user, text | (post, createdAt) |
| Follow | follower, following | unique pair; following for "who follows me" |
| Message | conversationId, from, to, text, readAt | (conversationId, createdAt) for chat history |
| Notification | user, actor, type, post, message, read | (user, createdAt) |

Things to notice:
- `password` has `select: false`, and `toJSON` deletes it, so it never leaks in a response.
- Passwords are hashed with **bcrypt** (12 rounds) in a `pre('save')` hook.
- Counters (followers, likes, comments) are **stored**, not counted on every request. Counting thousands of rows for every profile view would be slow.
- `conversationId` = both user ids sorted and joined. A→B and B→A give the same id, so one index serves the whole chat.

### `src/middleware/`
- **auth.js**: `protect` (must be logged in), `optionalAuth` (guests allowed, but we know who you are if you send a token), `restrictTo('creator')` (role check → 403).
- **validate.js**: turns express-validator results into one 422 response listing every bad field.
- **upload.js**: Multer saves images to `/uploads` with a random file name, allows only JPG/PNG/WEBP/GIF, max 5 MB.
- **errorHandler.js**: converts known errors (bad id, duplicate key, validation, expired JWT, file too big) into friendly messages. Unknown errors are logged and hidden in production.

### `src/utils/`
- **AppError**: `throw new AppError('Post not found', 404)` anywhere.
- **asyncHandler**: catches errors from async controllers so you don't write try/catch everywhere.
- **money.js**: rupees ↔ paise.
- **token.js**: sign and verify JWTs.
- **paginate.js**: safe `page` and `limit` (limit capped at 50).

---

## 4. Feature by feature

### 4.1 Sign up and log in (JWT)
- `POST /api/auth/register` validates input, checks email/username are free, creates the user, creates an empty wallet, and sends a welcome email (not awaited, so the user doesn't wait for it).
- `POST /api/auth/login` returns the same message for "wrong email" and "wrong password", so nobody can find out which emails are registered.
- The JWT contains only `{ id, role }`. A JWT is **signed, not encrypted**: anyone can read it, so never put secrets in it.
- Login and register are **rate-limited** (20 tries per 15 minutes per IP) to slow down password guessing.

### 4.2 Posts and locked content
- Only creators can post (`restrictTo('creator')`). Multer runs before validation because the form is multipart.
- `accessService.presentPosts(posts, viewer)` decides what each viewer sees:
  - free post → everything
  - locked post + owner or active subscriber → everything
  - locked post + anyone else → caption only, `mediaUrl: null`, `locked: true`
- It loads all subscriptions for a page of posts in **one query** (`$in`), not one query per post (the "N+1 query" problem).
- Liking or commenting on a locked post also checks access, so the API can't be used to interact with content you haven't paid for.

> In production the images would be on private cloud storage (S3/Cloudinary) with short-lived signed URLs.
> Here `/uploads` is public, so the lock only protects the URL from being shown. Mention this if asked.

### 4.3 Wallet (the most important part)
All money code is in `services/walletService.js`. Amounts are stored in **paise** (integers), because
decimals like `0.1 + 0.2` are not exact in JavaScript.

**Rule 1: atomic debit, so a balance can never go negative**

```js
Wallet.findOneAndUpdate(
  { user: userId, balance: { $gte: amount } },  // condition
  { $inc: { balance: -amount } },                // change
  { new: true }
)
```

The check and the subtraction happen in **one** database operation. If two withdrawals of ₹800 arrive
together on a ₹1000 balance, MongoDB applies them one at a time: the first matches, the second no longer
matches (balance is ₹200) and returns `null` → "Insufficient balance".
The wrong way is "read balance → check in JS → save", because both requests can read ₹1000 before either saves.

**Rule 2: idempotency, so a retried request doesn't move money twice**

The client sends a header `Idempotency-Key: <any unique string>` with a deposit or withdrawal.
1. We first insert a `pending` Transaction with that key. A unique index on (user, idempotencyKey) means only one insert can win.
2. If the same key comes again (double click, network retry), the insert fails with a duplicate error, we return the first transaction with `duplicate: true`, and no money moves.

**Rule 3: a ledger**
Every money movement writes a Transaction row with `balanceAfter`. The balance says *how much*; the ledger says *why*. You can rebuild or audit any balance from it.

**Withdrawals** take the money out immediately and stay `pending`. In a real system a payout job
(or an admin) would send it to the bank and mark it `completed`, or refund it if the payout fails.

**Deposits** here are test top-ups. In production: create a Razorpay order → user pays → Razorpay calls
your **webhook** → you verify the signature → only then credit the wallet (using the payment id as the idempotency key).

### 4.4 Subscriptions
`services/subscriptionService.js` → `subscribe(fanId, creatorId)`:

1. Checks: not yourself, the user is a creator, the creator has set a price.
2. **Redis lock**: `SET lock:subscribe:<fan>:<creator> 1 EX 15 NX`. `NX` = only if it doesn't exist. A second click while the first is running gets 409 instead of a second charge. `EX 15` makes sure the lock disappears even if the server crashes.
3. **Payment** (`walletService.paySubscription`): debit fan (atomic) → credit creator (price − 10% fee) → write both ledger rows. If crediting the creator fails after the fan was charged, the fan is **refunded automatically** (a "compensating action").
4. **Save the subscription**: one row per fan–creator pair. Renewing while still active **adds 30 days to the current end date**, so early renewal never wastes paid days.
5. Clear the fan's feed cache (locked posts are now unlocked), notify the creator live, and email them.
6. The lock is released in `finally`, even if something failed.

**Why not a MongoDB transaction?** Multi-document transactions need a replica set, and a local MongoDB is
usually a single server. The atomic-update + compensation approach works everywhere. With Atlas (which is a
replica set) you could wrap the payment in `session.withTransaction()`. Good interview discussion point.

### 4.5 Feed, likes and follows (Redis)
**Feed cache (cache-aside)** in `services/cacheService.js` and `controllers/feedController.js`:
1. Look in Redis: `feed:<userId>:<page>:<limit>`. Hit → return it (`"cached": true`), no MongoDB queries.
2. Miss → find followed + subscribed creators → load posts → apply lock rules → save in Redis for **60 seconds**.
3. Follow, unfollow or subscribe deletes that user's feed keys, so changes show at once.

Trade-off: a new post can take up to 60 seconds to appear in followers' feeds. That's normal for feeds
and saves a lot of database work. (Big platforms instead "fan out" new posts into each follower's feed list.)

**Like counters**: MongoDB `Post.likesCount` is the source of truth; Redis `post:likes:<id>` is a fast copy.
`INCRBY` is atomic, so thousands of likes at once never lose a count. If Redis restarts, the next read rebuilds the counter from MongoDB.

**One like per user** is guaranteed by the unique index on (post, user), not by an "if already liked" check,
because two fast requests could both pass a check.

### 4.6 Real-time chat and notifications (Socket.io)
`src/socket/index.js`:
- **Authentication**: `io.use()` verifies the JWT sent in `auth.token` before the connection is accepted.
- **Rooms**: each socket joins `user:<id>`. Sending to that room reaches every tab and phone the user has open.
- **Online status in Redis**: `INCR online:<id>` on connect, `DECR` on disconnect. A counter (not true/false) because one user can have several tabs; they're offline only when it reaches 0. Storing it in Redis means it would still work with several server instances.

`src/socket/chatHandlers.js`:
- `chat:send` → `chatService.sendMessage` → checks the **chat rule** → saves the message → emits `chat:message` to the receiver (and the sender's other tabs).
- **Chat rule**: two users can chat only if one has an active subscription to the other. This stops spam to creators and makes chat a paid perk.
- `chat:typing` is forwarded but never saved. `chat:read` marks messages read and tells the sender.
- Every event takes an **ack callback**, so the client knows if it worked.

**Notifications** (`services/notificationService.js`): saved in MongoDB (so offline users see them later)
and pushed live with `notification:new`. A failed notification never fails the like/comment/payment that caused it.

**Inbox** (`GET /api/chat/conversations`) uses one **aggregation pipeline**: match my messages → sort newest
→ group by conversation (take the latest message, count unread) → look up the other user.

---

## 5. The React frontend (`client/`)

| Part | File | What it does |
| --- | --- | --- |
| API helper | `src/api.js` | One `fetch` wrapper: adds the JWT, throws readable errors, logs out on 401, converts paise to rupees |
| Auth | `src/context/AuthContext.jsx` | Keeps the user and wallet; `login`, `register`, `logout`, `refresh` |
| Socket | `src/context/SocketContext.jsx` | One Socket.io connection for the whole app; unread count, live alerts, who is online |
| Routing | `src/App.jsx` | `RequireAuth` sends logged-out users to /login |
| Locked posts | `src/components/LockedStub.jsx` | The ticket with the price; subscribing calls the API, then reloads the posts |
| Likes | `src/components/PostCard.jsx` | "Optimistic update": the heart changes at once and is undone if the API fails |
| Wallet | `src/pages/Wallet.jsx` | Sends a new `Idempotency-Key` with every deposit/withdrawal |
| Chat | `src/pages/Chat.jsx` | Sends with `chat:send` + ack, falls back to REST if the socket is down, typing indicator, "Seen" |

The Vite dev server proxies `/api`, `/uploads` and `/socket.io` to port 5000 (`vite.config.js`), so the
browser sees one address and there are no CORS issues.

---

## 6. Security checklist (what's in the code)

| Risk | Protection |
| --- | --- |
| Stolen passwords | bcrypt hashing, password never returned |
| Password guessing | rate limit on login/register, same error for wrong email or password |
| Fake or expired tokens | JWT verified on every protected route and socket connection |
| Users doing creator actions | `restrictTo('creator')` |
| Editing other people's data | every update filters by `req.user._id` (posts, notifications) |
| Bad input | express-validator on every body/param, Mongoose schema limits |
| Malicious uploads | image types only, 5 MB limit, random file names |
| Negative balances, double charges | atomic debit, idempotency keys, Redis lock |
| Unsafe HTTP headers | helmet |
| Huge JSON bodies | `express.json({ limit: '100kb' })` |

---

## 7. Questions you may be asked, with short answers

1. **How do you stop a balance going negative when two withdrawals happen at once?**
   One atomic `findOneAndUpdate` with `balance: { $gte: amount }` in the filter. Check and update happen together.
2. **What happens if the user clicks "Pay" twice?**
   Deposits/withdrawals use an idempotency key with a unique index; subscriptions use a Redis `SET NX EX` lock.
3. **Why store money in paise?** Integers are exact; floating point decimals are not.
4. **How does everyone get the same real-time update?** Each user is in a Socket.io room; the server emits to the room. Shared state (online users) lives in Redis.
5. **How would you scale Socket.io to several servers?** Add the Socket.io Redis adapter so an emit on one server reaches users connected to another.
6. **Why cache the feed and not posts?** The feed needs several queries (follows, subscriptions, posts, likes); caching the result saves all of them. Short TTL plus clearing on follow/subscribe keeps it fresh.
7. **How is locked content protected?** The API removes the image URL for non-subscribers and blocks likes/comments. In production, files would be private in S3 with signed URLs.
8. **What if the creator credit fails after the fan is charged?** The fan is refunded automatically and a refund row is written. With a replica set, a MongoDB transaction would do this atomically.
9. **Why a unique index for likes instead of checking first?** Two requests can pass the same check at the same time; a unique index can't be bypassed.
10. **What does JWT contain and is it safe?** Only user id and role. It's signed (can't be changed) but not encrypted (can be read).

---

## 8. What to build next (if you have time)

1. Razorpay test-mode orders + verified webhook for real deposits.
2. A payout job that completes or refunds pending withdrawals.
3. Socket.io Redis adapter for multiple servers.
4. Images on Cloudinary/S3 with signed URLs for locked posts.
5. Automated tests with Jest + Supertest (start with the wallet).
6. A cron job that notifies fans 3 days before a subscription expires.
