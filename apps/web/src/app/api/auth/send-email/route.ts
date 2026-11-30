import { MailtrapClient } from "mailtrap";
import { Webhook } from "standardwebhooks";
import { getMailtrapConfig } from "../../../../server/mailtrap";

export const runtime = "nodejs";

type AuthEmailEvent = {
  user?: { email?: unknown };
  email_data?: { email_action_type?: unknown; token?: unknown };
};

function hookError(status: number, message: string) {
  return Response.json({ error: { http_code: status, message } }, { status });
}

export async function POST(request: Request) {
  const headers = {
    "webhook-id": request.headers.get("webhook-id") ?? "",
    "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
    "webhook-signature": request.headers.get("webhook-signature") ?? "",
  };
  if (!headers["webhook-id"] || !headers["webhook-timestamp"] || !headers["webhook-signature"]) {
    return hookError(401, "Missing Auth Hook signature.");
  }

  const config = getMailtrapConfig();
  if (!config) return hookError(503, "Salo email delivery is unavailable.");

  let payload: unknown;
  try {
    payload = new Webhook(config.hookSecret).verify(await request.text(), headers);
  } catch {
    return hookError(401, "Invalid Auth Hook signature or payload.");
  }

  if (!payload || typeof payload !== "object") return hookError(400, "Invalid Auth Hook payload.");
  const { user, email_data: emailData } = payload as AuthEmailEvent;
  const email = user?.email;
  const token = emailData?.token;
  const action = emailData?.email_action_type;

  if (action !== "signup" && action !== "magiclink" && action !== "recovery") {
    return hookError(400, "Unsupported Salo authentication email type.");
  }
  if (typeof email !== "string" || typeof token !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(token)) {
    return hookError(400, "The sign-in email requires a valid address and six-digit code.");
  }

  try {
    const client = new MailtrapClient({ token: config.token });
    const recovery = action === "recovery";
    const instruction = recovery ? "Enter the code below in Salo to reset your password." : "Enter the code below in Salo to continue.";
    const result = await client.send({
      from: config.sender,
      to: [{ email }],
      subject: recovery ? "Your Salo password reset code" : "Your Salo sign-in code",
      text: `${instruction}\n\n${token}\n\nThe code expires in 10 minutes. If you didn’t request it, you can ignore this email.`,
      category: recovery ? "Salo password reset" : "Salo sign-in",
    });
    if (result.success) return Response.json({});
  } catch {
    // Mailtrap errors can include request credentials or the email payload.
  }

  return hookError(502, "Salo could not send the authentication email.");
}
