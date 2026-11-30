import { getWaitlistConfig } from "../../../server/waitlist";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function unavailable() {
  return Response.json({ error: "Waitlist unavailable." }, { status: 503 });
}

async function readEmail(request: Request) {
  const contentType = request.headers.get("content-type");

  if (contentType?.startsWith("application/x-www-form-urlencoded")) {
    const form = await request.formData().catch(() => null);
    return form?.get("email");
  }

  const input: unknown = await request.json().catch(() => null);
  return input !== null && typeof input === "object" && "email" in input
    ? input.email
    : null;
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ error: "Open the waitlist on Salo." }, { status: 403 });
  }

  const config = getWaitlistConfig();
  if (!config) return unavailable();

  const rawEmail = await readEmail(request);
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";

  if (email.length > 254 || !emailPattern.test(email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  try {
    const response = await fetch(config.endpoint, {
      method: "POST",
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (response.ok) return Response.json({ ok: true });
  } catch {
    // Keep connection and database details on the server.
  }

  return unavailable();
}
