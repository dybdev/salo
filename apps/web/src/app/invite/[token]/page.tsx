import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "../../wordmark";

export const metadata: Metadata = {
  title: "Group invite",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const valid = /^[a-f0-9]{64}$/.test(token);

  return (
    <>
      <header className="site-header">
        <div className="site-width"><Wordmark /></div>
      </header>
      <main className="site-width invite-layout">
        <div className="invite-copy">
          <h1>{valid ? "You’re invited to Salo." : "This invite link looks incomplete."}</h1>
          <p>
            {valid
              ? "If Salo is installed on this phone, open the app to view your invitation. Otherwise, ask the person who invited you about access."
              : "Ask the person who invited you to share the link again."}
          </p>
          {valid ? (
            <a className="button button-lime" href={`salo://invite/${token}`}>Open Salo</a>
          ) : (
            <Link className="button button-lime" href="/">Go to Salo home</Link>
          )}
        </div>
      </main>
    </>
  );
}
