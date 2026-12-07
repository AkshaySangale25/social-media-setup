import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Icon from '../components/Icon';

const MAX_MB = 5;

export default function NewPost() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState('free');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Free the preview URL when the image changes or the page closes.
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  if (user.role !== 'creator') return <Navigate to="/" replace />;

  const pick = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) {
      setError(`That image is larger than ${MAX_MB} MB. Choose a smaller one.`);
      return;
    }
    setError('');
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setError('Choose a photo to post.');
    setBusy(true);
    setError('');
    const form = new FormData();
    form.append('image', file); // field name must match upload.single('image') on the server
    form.append('caption', caption);
    form.append('visibility', visibility);
    try {
      await api('/posts', { method: 'POST', form });
      toast('Posted', 'success');
      navigate(`/u/${user.username}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="page-head">
        <div>
          <h1 className="page-title">New post</h1>
          <p className="page-sub">JPG, PNG, WEBP or GIF, up to {MAX_MB} MB.</p>
        </div>
      </div>

      <label className="drop">
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={pick} />
        {preview ? (
          <img src={preview} alt="Preview of your photo" />
        ) : (
          <span>
            <Icon name="image" size={40} />
            <br />
            <strong>Choose a photo</strong>
          </span>
        )}
      </label>

      <label className="field">
        <span>Caption</span>
        <textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} placeholder="Say something about this photo" />
      </label>

      <fieldset className="choice" style={{ border: 0, padding: 0, margin: '0 0 20px' }}>
        <legend style={{ position: 'absolute', left: -9999 }}>Who can see this post</legend>
        <label>
          <input type="radio" name="visibility" value="free" checked={visibility === 'free'} onChange={(e) => setVisibility(e.target.value)} />
          <strong>Everyone</strong>
          <small>Anyone can see it. Good for gaining followers.</small>
        </label>
        <label>
          <input type="radio" name="visibility" value="subscribers" checked={visibility === 'subscribers'} onChange={(e) => setVisibility(e.target.value)} />
          <strong>Subscribers only</strong>
          <small>Others see a locked pass with your price.</small>
        </label>
      </fieldset>

      {visibility === 'subscribers' && !user.subscriptionPrice && (
        <p className="form-error">Set your monthly price in Settings first, or fans won&rsquo;t be able to unlock this post.</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn" disabled={busy || !file}>{busy ? 'Posting…' : 'Post'}</button>
    </form>
  );
}
