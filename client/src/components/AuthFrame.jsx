// Shared left panel for the log-in and sign-up screens.
export default function AuthFrame({ children }) {
  return (
    <div className="auth">
      <section className="auth-art">
        <span className="brand"><span className="brand-mark" aria-hidden="true" />CreatorHub</span>
        <div>
          <h2 className="auth-headline">Your best work, behind your own pass.</h2>
          <p>Post photos for everyone or only for subscribers, get paid monthly into your wallet, and talk to the fans who back you.</p>
        </div>
        <div className="auth-tickets" aria-hidden="true">
          <div className="pass">
            <div className="pass-main">
              <span className="pass-label">Monthly pass</span>
              <span className="pass-amount">₹199</span>
              <span className="pass-holder">@riya.creates</span>
            </div>
            <div className="pass-stub"><span className="pass-note">Subscribers only</span></div>
          </div>
          <div className="pass">
            <div className="pass-main">
              <span className="pass-label">Earned this month</span>
              <span className="pass-amount">₹8,955</span>
              <span className="pass-holder">50 subscribers</span>
            </div>
            <div className="pass-stub"><span className="pass-note">Paid to wallet</span></div>
          </div>
        </div>
      </section>
      <section className="auth-panel">{children}</section>
    </div>
  );
}
