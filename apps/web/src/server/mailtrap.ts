const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getMailtrapConfig() {
  const token = process.env.MAILTRAP_API_TOKEN?.trim();
  const email = process.env.MAILTRAP_FROM_EMAIL?.trim();
  const name = process.env.MAILTRAP_FROM_NAME?.trim() || "Salo";
  const hookSecret = process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET?.trim().replace(/^v1,/, "");

  if (!token || !email || !emailPattern.test(email) || !hookSecret) return null;

  return { token, sender: { email, name }, hookSecret };
}
