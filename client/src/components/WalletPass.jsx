// The wallet balance drawn as a pass with a punched tear line.
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { rupees } from '../api';

export default function WalletPass({ large = false }) {
  const { user, wallet } = useAuth();
  return (
    <div className={`pass ${large ? 'pass-large' : ''}`}>
      <div className="pass-main">
        <span className="pass-label">Wallet balance</span>
        <span className="pass-amount">{wallet ? rupees(wallet.balance) : '…'}</span>
        <span className="pass-holder">@{user.username}</span>
      </div>
      <div className="pass-stub">
        {large ? (
          <span className="pass-note">{user.role === 'creator' ? 'Earnings and top-ups' : 'Used for subscriptions'}</span>
        ) : (
          <Link to="/wallet" className="pass-link">Add money</Link>
        )}
      </div>
    </div>
  );
}
