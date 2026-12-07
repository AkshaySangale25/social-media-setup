import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthFrame from '../components/AuthFrame';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', role: 'fan' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(form);
      // New creators go to settings first to set their monthly price.
      navigate(form.role === 'creator' ? '/settings' : '/explore', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <form className="auth-form" onSubmit={submit}>
        <h1>Create your account</h1>
        <p>Pick how you&rsquo;ll use CreatorHub. You can follow creators either way.</p>

        <fieldset className="role-pick" style={{ border: 0, padding: 0, margin: '0 0 18px' }}>
          <legend className="sr-only" style={{ position: 'absolute', left: -9999 }}>Account type</legend>
          <label>
            <input type="radio" name="role" value="fan" checked={form.role === 'fan'} onChange={set('role')} />
            <strong>I&rsquo;m a fan</strong>
            <small>Subscribe and chat with creators</small>
          </label>
          <label>
            <input type="radio" name="role" value="creator" checked={form.role === 'creator'} onChange={set('role')} />
            <strong>I&rsquo;m a creator</strong>
            <small>Post work and earn monthly</small>
          </label>
        </fieldset>

        <label className="field">
          <span>Full name</span>
          <input value={form.name} onChange={set('name')} autoComplete="name" required maxLength={60} />
        </label>
        <label className="field">
          <span>Username</span>
          <input value={form.username} onChange={set('username')} autoComplete="username" required pattern="[A-Za-z0-9_.]{3,30}" />
          <small>3–30 characters: letters, numbers, _ and .</small>
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" required minLength={8} />
          <small>At least 8 characters</small>
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="auth-switch">Already have an account? <Link to="/login" className="text-link">Log in</Link></p>
      </form>
    </AuthFrame>
  );
}
