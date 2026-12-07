// Shown instead of the photo on a subscribers-only post.
// The ticket stub carries the price and the one action that unlocks it.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, rupees } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Icon from './Icon';

export default function LockedStub({ creator, onUnlocked }) {
  const { refresh, wallet } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const price = creator?.subscriptionPrice || 0;
  const short = wallet && price > wallet.balance;

  const subscribe = async () => {
    setBusy(true);
    try {
      await api(`/subscriptions/${creator._id}`, { method: 'POST' });
      toast(`Subscribed to ${creator.name}`, 'success');
      await refresh();
      onUnlocked?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="locked">
      <div className="locked-grain" aria-hidden="true" />
      <div className="ticket">
        <div className="ticket-top">
          <Icon name="lock" size={18} />
          <span>For {creator?.name?.split(' ')[0] || 'their'}&rsquo;s subscribers</span>
        </div>
        {price ? (
          <>
            <div className="ticket-price">
              {rupees(price)}<small>/month</small>
            </div>
            {short ? (
              <Link to="/wallet" className="btn btn-money">Add money to subscribe</Link>
            ) : (
              <button type="button" className="btn btn-money" onClick={subscribe} disabled={busy}>
                {busy ? 'Subscribing…' : `Subscribe for ${rupees(price)}`}
              </button>
            )}
          </>
        ) : (
          <p className="ticket-note">This creator hasn&rsquo;t opened subscriptions yet.</p>
        )}
      </div>
    </div>
  );
}
