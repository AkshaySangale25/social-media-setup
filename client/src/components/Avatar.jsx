// Profile picture, or the person's initials on a colour picked from their name.
const SHADES = ['#5B3FD6', '#C2418B', '#1F8A70', '#D9822B', '#2F6FDB', '#8A4FBF'];

export default function Avatar({ user, size = 40, online }) {
  const name = user?.name || user?.username || '?';
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const shade = SHADES[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % SHADES.length];

  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: shade }}>
      {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}
      {online !== undefined && <span className={`presence ${online ? 'is-online' : ''}`} aria-label={online ? 'Online' : 'Offline'} />}
    </span>
  );
}
