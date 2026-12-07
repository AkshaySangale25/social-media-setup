import { useCallback, useEffect, useState } from 'react';
import { api, newIdempotencyKey, rupees, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import WalletPass from '../components/WalletPass';

const LABELS = {
  deposit: 'Added money',
  withdrawal: 'Withdrawal',
  subscription_payment: 'Subscription to',
  subscription_earning: 'Subscription from',
  refund: 'Refund',
};

function MoneyForm({ title, hint, action, buttonLabel, quick, kind, onDone }) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      // One key per click: if the request is retried, the server won't move the money twice.
      await api(`/wallet/${action}`, {
        method: 'POST',
        body: { amount: Number(amount) },
        headers: { 'Idempotency-Key': newIdempotencyKey() },
      });
      toast(`${action === 'deposit' ? 'Added' : 'Withdrawal requested:'} ₹${amount}`, 'success');
      setAmount('');
      onDone();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="wallet-box" onSubmit={submit}>
      <h2>{title}</h2>
      <p>{hint}</p>
      <div className="amount-row">
        <input type="number" min="1" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount in ₹" aria-label={`${title} amount in rupees`} required />
        <button type="submit" className={`btn ${kind === 'money' ? 'btn-money' : ''}`} disabled={busy || !amount}>{busy ? '…' : buttonLabel}</button>
      </div>
      {quick && (
        <div className="quick">
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => setAmount(String(q))}>₹{q}</button>
          ))}
        </div>
      )}
    </form>
  );
}

export default function Wallet() {
  const { user, refresh } = useAuth();
  const [txs, setTxs] = useState(null);

  const loadTxs = useCallback(() => {
    api('/wallet/transactions?limit=50').then((r) => setTxs(r.data)).catch(() => setTxs([]));
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
    loadTxs();
  }, [refresh, loadTxs]);

  const done = () => {
    refresh().catch(() => {});
    loadTxs();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Wallet</h1>
          <p className="page-sub">
            {user.role === 'creator'
              ? 'Subscription earnings land here after the 10% platform fee.'
              : 'Add money once and use it for any subscription.'}
          </p>
        </div>
      </div>

      <WalletPass large />

      <div className="wallet-actions">
        <MoneyForm
          title="Add money"
          hint="Test top-up. No real payment is taken."
          action="deposit"
          buttonLabel="Add"
          kind="money"
          quick={[199, 500, 1000]}
          onDone={done}
        />
        {user.role === 'creator' && (
          <MoneyForm
            title="Withdraw"
            hint="Minimum ₹100. Sent to your bank after review."
            action="withdraw"
            buttonLabel="Withdraw"
            onDone={done}
          />
        )}
      </div>

      <h2 className="section-title">History</h2>
      {txs === null && <p className="muted">Loading history…</p>}
      {txs?.length === 0 && <p className="muted">No transactions yet. Add money to get started.</p>}
      <ul className="ledger">
        {txs?.map((t) => (
          <li key={t._id}>
            <span className="what">
              {LABELS[t.type] || t.type}{t.counterparty ? ` @${t.counterparty.username}` : ''}
            </span>
            <span className={`amt ${t.direction}`}>{t.direction === 'credit' ? '+' : '−'}{rupees(t.amount)}</span>
            <span className="when">{timeAgo(t.createdAt)}{t.note ? ` · ${t.note}` : ''}</span>
            <span className={`status ${t.status}`}>{t.status === 'completed' ? 'Done' : t.status === 'pending' ? 'Processing' : 'Failed'}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
