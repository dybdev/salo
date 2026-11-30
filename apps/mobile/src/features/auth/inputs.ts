export function authDestination(next?: string) {
  return typeof next === 'string' && /^\/(invite|trip|settle)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(next)
    ? next : '/';
}

export function normalizedEmail(value: string) {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function normalizedPhone(value: string) {
  const number = value.trim().replace(/[\s()-]/g, '');
  if (/^09\d{9}$/.test(number)) return `+63${number.slice(1)}`;
  if (/^9\d{9}$/.test(number)) return `+63${number}`;
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : null;
}

export function validPassword(value: string) {
  if (value.length < 8 || value.length > 72) return false;
  try { return encodeURI(value).replace(/%[a-f0-9]{2}/gi, '_').length <= 72; }
  catch { return false; }
}

export function readOAuthCode(url: string, callback: string) {
  const result = new URL(url);
  const expected = new URL(callback);
  if (result.protocol !== expected.protocol || result.host !== expected.host || result.pathname !== expected.pathname) {
    return null;
  }
  return result.searchParams.get('code');
}
