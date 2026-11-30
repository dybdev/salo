"use client";

import { useState, type FormEvent } from "react";

export function WaitlistForm({ enabled }: { enabled: boolean }) {
  const [state, setState] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || state === "submitting" || state === "success") return;

    const form = event.currentTarget;
    const email = new FormData(form).get("email");
    setState("submitting");
    setNotice("Joining the waitlist…");

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(12000),
      });

      if (response.ok) {
        form.reset();
        setState("success");
        setNotice("You’re on the waitlist. We’ll email you when early access opens.");
        return;
      }

      if (response.status === 400) {
        setNotice("Enter a valid email address and try again.");
      } else {
        setNotice("We couldn’t add you right now. Please try again in a moment.");
      }
    } catch {
      setNotice("We couldn’t add you right now. Check your connection and try again.");
    }

    setState("error");
  }

  const disabled = !enabled || state === "submitting" || state === "success";

  return (
    <form className="waitlist-form" action="/api/waitlist" method="post" onSubmit={submit}>
      <label htmlFor="email">Email address</label>
      <div className="waitlist-fields">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          maxLength={254}
          aria-describedby="waitlist-status"
          disabled={disabled}
          required
        />
        <button className="button button-lime" type="submit" disabled={disabled}>
          {state === "success" ? "On the list" : "Join the waitlist"}
        </button>
      </div>
      <p className="waitlist-notice" id="waitlist-status" role="status">
        {enabled ? notice : "Waitlist sign-ups aren’t open yet."}
      </p>
    </form>
  );
}
