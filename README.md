# CreatorHub API

Backend for a **creator subscription platform**: creators post photos, fans subscribe to unlock
"subscribers only" posts, money moves through wallets, and fans and creators chat in real time.

Built with **Node.js, Express.js, MongoDB, Redis, Socket.io, JWT, Multer and Nodemailer**.

> New to the code? Read [`docs/EXPLANATION.md`](docs/EXPLANATION.md). It explains every folder,
> every feature, and the design decisions you will be asked about in an interview.

---

## Features

| Area | What it does |
| --- | --- |
| Auth | Sign up / log in with JWT, two roles (`fan`, `creator`), bcrypt password hashing, rate-limited login |
| Profiles | Public profiles, avatar upload, follow / unfollow, follower counts |
| Posts | Creators upload photos (Multer) marked `free` or `subscribers`; locked posts hide the image from non-subscribers |
| Wallet | Test top-up, creator withdrawals, full transaction history; atomic balance updates and idempotency keys |
| Subscriptions | Monthly subscription paid from the wallet, platform fee, early renewal adds days, Redis lock against double charges |
| Social | Likes (Redis counters), comments, feed of followed and subscribed creators (Redis cache) |
| Real time | Socket.io chat (subscribers only), typing indicator, read receipts, online status, live notifications |
| Email | Welcome email and new-subscriber email with Nodemailer |

---

## Frontend (React + Vite)

The `client/` folder is a React app for the whole API: log in, feed, locked posts that unlock
when you subscribe, discover creators, profiles, new posts, wallet, live chat and alerts.

```bash
# terminal 1: the API
npm run dev

# terminal 2: the React app
cd client
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards `/api`, `/uploads` and `/socket.io` to the API on port 5000,
so no CORS setup is needed.

To run everything from one server: `cd client && npm run build`, then restart the API and open
http://localhost:5000. The API serves `client/dist` when it exists.

Try it with two browsers (or one normal + one private window): sign up a creator in one and a fan in
the other, set the creator's price in Settings, post a "Subscribers only" photo, add money as the fan,
subscribe from the locked post, then chat.

---

## Folder structure

```
src/
  server.js           Starts MongoDB, Redis, HTTP server and Socket.io
  app.js              Express app: middleware + routes
  config/             env, MongoDB, Redis, Nodemailer
  models/             10 Mongoose models
  middleware/         auth (JWT), validation, Multer upload, error handler
  services/           Business logic: wallet, subscriptions, access rules, cache, chat, notifications
  controllers/        Read the request, call services, send the response
  routes/             URL -> middleware -> controller
  socket/             Socket.io auth, presence and chat events
  utils/              Small helpers (errors, money, tokens, pagination)
client/               React + Vite frontend (pages, components, contexts)
public/               Browser page for testing Socket.io chat
postman/              Postman collection with every API
docs/EXPLANATION.md   Full explanation of the project
uploads/              Uploaded images (not committed to git)
```

---

## Run it on Windows

### 1. Install the tools

| Tool | Option A: on your laptop | Option B: free cloud (no install) |
| --- | --- | --- |
| Node.js 18+ | https://nodejs.org (LTS) | — |
| MongoDB | MongoDB Community Server (installs as a Windows service) | MongoDB Atlas free cluster |
| Redis | Memurai Developer edition (Redis for Windows) | Redis Cloud free database |

### 2. Install packages

```bash
npm install
```

### 3. Create your `.env`

```bash
copy .env.example .env
```

Open `.env` and set `MONGO_URI`, `REDIS_URL` and a long random `JWT_SECRET`.
Leave the SMTP values empty to print emails in the terminal instead of sending them.

### 4. Start the server

```bash
npm run dev
```

You should see:

```
MongoDB connected: ...
Redis connected
CreatorHub API running at http://localhost:5000
```

Check it: open http://localhost:5000/api/health

---

## Try the full flow (Postman)

1. Import `postman/CreatorHub.postman_collection.json` into Postman.
2. **Register a creator** and a **fan** (the login requests save each token automatically).
3. Creator: **Set subscription price** (e.g. ₹199), then **Create post** with an image and `visibility = subscribers`.
4. Fan: **Get creator posts** → the post shows `"locked": true` and no image.
5. Fan: **Deposit** ₹500 → **Subscribe** to the creator.
6. Fan: **Get creator posts** again → the post is unlocked.
7. Creator: **Wallet** → you see the earning minus the 10% platform fee.
8. Open http://localhost:5000/socket-test in two browser windows, paste the fan token in one and the creator token in the other, and chat.

---

## API summary

All routes start with `/api`. 🔒 = needs `Authorization: Bearer <token>`.

| Method | Route | Who |
| --- | --- | --- |
| POST | `/auth/register` | anyone |
| POST | `/auth/login` | anyone |
| GET | `/auth/me` | 🔒 |
| GET | `/users?role=creator&q=` (search) | anyone |
| GET | `/users/:username` | anyone |
| PATCH | `/users/me` (form-data: name, bio, avatar) | 🔒 |
| PATCH | `/users/me/subscription-price` | 🔒 creator |
| POST / DELETE | `/users/:id/follow` | 🔒 |
| GET | `/users/:id/posts` | anyone |
| POST | `/posts` (form-data: image, caption, visibility) | 🔒 creator |
| GET / DELETE | `/posts/:id` | anyone / 🔒 owner |
| POST / DELETE | `/posts/:id/like` | 🔒 |
| GET / POST | `/posts/:id/comments` | anyone / 🔒 |
| GET | `/feed` | 🔒 |
| GET | `/wallet` | 🔒 |
| POST | `/wallet/deposit` (header `Idempotency-Key` optional) | 🔒 |
| POST | `/wallet/withdraw` | 🔒 creator |
| GET | `/wallet/transactions` | 🔒 |
| POST | `/subscriptions/:creatorId` | 🔒 |
| GET | `/subscriptions` | 🔒 |
| GET | `/subscriptions/subscribers` | 🔒 creator |
| GET | `/chat/conversations` | 🔒 |
| GET / POST | `/chat/:userId/messages` | 🔒 |
| PATCH | `/chat/:userId/read` | 🔒 |
| GET | `/notifications` | 🔒 |
| PATCH | `/notifications/read-all`, `/notifications/:id/read` | 🔒 |

### Socket.io events

Connect with `io('http://localhost:5000', { auth: { token } })`.

| Direction | Event | Data |
| --- | --- | --- |
| client → server | `chat:send` | `{ to, text }` + ack callback |
| client → server | `chat:typing` | `{ to, isTyping }` |
| client → server | `chat:read` | `{ withUser }` + ack |
| client → server | `presence:check` | `[userIds]` + ack |
| server → client | `chat:message` | the saved message |
| server → client | `chat:typing`, `chat:read` | typing / read receipts |
| server → client | `notification:new` | a new notification |
| server → client | `presence:update` | `{ userId, online }` |

---

## Money rules

- Amounts are sent in **rupees** and stored in **paise** (integers) to avoid decimal errors.
- Subscription: fan pays the full price, creator receives price minus `PLATFORM_FEE_PERCENT` (default 10%).
- Deposits are test top-ups. A real app would credit the wallet only after a verified Razorpay webhook.
