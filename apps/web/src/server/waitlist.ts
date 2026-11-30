export function getWaitlistConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;

  try {
    const endpoint = new URL("/rest/v1/waitlist", url);
    if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") return null;
    endpoint.searchParams.set("on_conflict", "email");
    return { endpoint, serviceRoleKey };
  } catch {
    return null;
  }
}
