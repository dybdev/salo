import { getWaitlistConfig } from "../server/waitlist";
import { WaitlistForm } from "./waitlist-form";
import { Wordmark } from "./wordmark";

export const dynamic = "force-dynamic";

const useCases = [
  {
    title: "Trip bookings",
    description: "Set an ambag and a deadline for the villa, van, or ferry. See how much has come in before you book.",
  },
  {
    title: "Shared meals",
    description: "Split the tab with the people who ordered. Keep the extra round and the shared pulutan on the right bill.",
  },
  {
    title: "Household bills",
    description: "Track rent, utilities, and shared groceries. See who’s paid and what’s still due this month.",
  },
];

export default function Home() {
  return (
    <>
      <header className="site-header">
        <div className="site-width flex items-center justify-between gap-4">
          <Wordmark />
          <span className="launch-label">Coming soon</span>
        </div>
      </header>

      <main id="main">
        <section className="site-width hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">Tuloy ang plano.</h1>
            <p>Collect ambag before you book, split the bill after you eat, and see who’s paid back.</p>
            <a className="button button-lime" href="#waitlist">Join the waitlist</a>
          </div>

          <figure className="booking-preview">
            <div className="booking-card">
              <div className="booking-header">
                <div>
                  <p className="booking-trip">La Union trip</p>
                  <h2>Villa deposit</h2>
                </div>
                <span className="booking-state">Collecting</span>
              </div>
              <div className="booking-amount">
                <strong>₱10,000</strong>
                <span>of ₱12,000 received</span>
              </div>
              <div
                className="booking-meter"
                role="meter"
                aria-label="Villa deposit progress"
                aria-valuemin={0}
                aria-valuemax={12000}
                aria-valuenow={10000}
                aria-valuetext="10,000 pesos received out of 12,000 pesos"
              >
                <span />
              </div>
              <div className="booking-detail">
                <span>5 of 6 paid</span>
                <strong>₱2,000 to go</strong>
              </div>
              <div className="booking-share">
                <span className="booking-share-icon" aria-hidden="true" />
                <p><strong>Your ambag is ₱2,000</strong><br />Due Friday</p>
              </div>
            </div>
            <figcaption>Example booking</figcaption>
          </figure>
        </section>

        <section className="site-width uses" aria-labelledby="uses-title">
          <h2 id="uses-title">From ambag to bayad.</h2>
          <div>
            <dl className="uses-list">
              {useCases.map(({ title, description }) => (
                <div className="use-case" key={title}>
                  <dt>{title}</dt>
                  <dd>{description}</dd>
                </div>
              ))}
            </dl>
            <p className="uses-note">Pay friends directly with GCash or Maya and track repayments in Salo.</p>
          </div>
        </section>

        <section className="waitlist-section" id="waitlist" aria-labelledby="waitlist-title">
          <div className="site-width waitlist-layout">
            <div>
              <h2 id="waitlist-title">Want to try Salo?</h2>
              <p>Leave your email for early access updates.</p>
            </div>
            <WaitlistForm enabled={Boolean(getWaitlistConfig())} />
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-width"><Wordmark /></div>
      </footer>
    </>
  );
}
