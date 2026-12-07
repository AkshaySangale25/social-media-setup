import { useState } from 'react';
import { api, rupees } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/Avatar';

export default function Settings() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || '');
  const [avatar, setAvatar] = useState(null);
  const [price, setPrice] = useState(user.subscriptionPrice ? String(user.subscriptionPrice / 100) : '');
  const [busy, setBusy] = useState('');

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy('profile');
    const form = new FormData();
    form.append('name', name);
    form.append('bio', bio);
    if (avatar) form.append('avatar', avatar);
    try {
      await api('/users/me', { method: 'PATCH', form });
      await refresh();
      setAvatar(null);
      toast('Profile saved', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const savePrice = async (e) => {
    e.preventDefault();
    setBusy('price');
    try {
      await api('/users/me/subscription-price', { method: 'PATCH', body: { price: Number(price) } });
      await refresh();
      toast(`Price saved: ₹${price} a month`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const previewUser = avatar ? { ...user, avatarUrl: URL.createObjectURL(avatar) } : user;
  const earn = price ? Math.round(Number(price) * 90) : 0; // creator keeps 90% (in paise)

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">How you appear to others on CreatorHub.</p>
        </div>
      </div>

      {user.role === 'creator' && (
        <form className="panel" onSubmit={savePrice}>
          <h2>Monthly subscription price</h2>
          <label className="field">
            <span>Price in rupees</span>
            <input type="number" min="10" max="10000" step="1" value={price} onChange={(e) => setPrice(e.target.value)} required />
            <small>
              Between ₹10 and ₹10,000.{' '}
              {earn > 0 && `You keep ${rupees(earn)} from each subscriber after the 10% platform fee.`}
            </small>
          </label>
          <button type="submit" className="btn btn-money" disabled={busy === 'price'}>{busy === 'price' ? 'Saving…' : 'Save price'}</button>
        </form>
      )}

      <form className="panel" onSubmit={saveProfile}>
        <h2>Profile</h2>
        <div className="avatar-edit">
          <Avatar user={previewUser} size={72} />
          <label className="btn btn-ghost btn-small">
            Change photo
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => setAvatar(e.target.files?.[0] || null)} />
          </label>
        </div>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
        <label className="field">
          <span>Bio</span>
          <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} placeholder="Tell people what you post" />
          <small>{bio.length}/300</small>
        </label>
        <button type="submit" className="btn" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving…' : 'Save profile'}</button>
      </form>
    </>
  );
}
