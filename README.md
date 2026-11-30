# Salo

Salo collects trip contributions, splits meals, and tracks everyday bills. The mobile app uses Expo and the Coming Soon page uses Next.js.

## Run locally

Use Node 24 and pnpm 12.

```sh
pnpm install
pnpm --filter @salo/mobile web
pnpm web
```

The mobile browser preview opens in demo mode until Supabase is configured. Open La Union weekend, tap **Pay my share**, report the sample payment, and tap **Confirm demo receipt**. To run on a phone, install an Expo development build for this project and run `pnpm --filter @salo/mobile start --dev-client`. EAS profiles are in `apps/mobile/eas.json`.

## Connect Supabase

For local development, start the Supabase stack with `supabase start`. Apply the migrations in `supabase/migrations` to the same project used by the app and landing page. The migrations create the trip and expense ledger, private QR bucket, email-bound invites, and waitlist.

- Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in the project URL and publishable key.
- Copy `apps/web/.env.example` to `apps/web/.env.local`. The waitlist route uses the service-role key on the server. App links use the iOS team ID and Android signing certificate fingerprint.
- For private staging email tests, use [Mailtrap Sandbox](#test-staging-email-with-mailtrap-sandbox). For real inbox delivery, use the [Mailtrap Auth Hook](#send-sign-in-codes-with-mailtrap). Local Supabase uses the templates in `supabase/templates`.
- Set `EXPO_PUBLIC_INVITE_ORIGIN` to the HTTPS landing-page domain when app links are configured. During development, Salo can generate its own Expo link.

The connected trip screens store reports and confirmations in Postgres. Meals and Bills currently save to the device, scoped to the signed-in account. The sample QR in demo mode is for preview.

## Test staging email with Mailtrap Sandbox

Mailtrap Sandbox captures staging email in a test inbox. Use it to test signup and password reset before a sending domain is verified.

1. Create or select a Salo Staging inbox in [Mailtrap Sandbox](https://mailtrap.io/sandboxes). Use its SMTP host, port, username, and password in **Authentication → SMTP Settings** on `salo-staging`. If using the Mailtrap API to retrieve those settings, keep the Sandbox token in the ignored `apps/web/.env.local` file as `MAILTRAP_API_TOKEN`.
2. Keep the **Send Email** hook disabled on staging while testing over SMTP. Use the signup and recovery templates from `supabase/templates` so the messages contain the six-digit code the app expects.
3. Sign up in Salo Staging and read the confirmation code in the Sandbox inbox. After signing in, sign out and repeat with **Forgot password?** to test account recovery.

## Send sign-in codes with Mailtrap

The Next.js server delivers Salo's signup verification and password reset codes through the Mailtrap Node.js SDK. Supabase generates and verifies the codes. The endpoint accepts signed Supabase requests and takes the recipient from the verified payload.

1. Verify a sending domain you control in [Mailtrap Sending Domains](https://mailtrap.io/domains). Create an API token permitted to send from that domain.
2. In **Authentication → Auth Hooks** for the Supabase project that will send real emails, generate a signing secret for the HTTP **Send Email** hook. Add these values to `apps/web/.env.local` for local development and to the Next.js host's server environment.

   | Variable | Value |
   | --- | --- |
   | `MAILTRAP_API_TOKEN` | Your Mailtrap Email Sending API token. This replaces `<YOUR_API_TOKEN>`. |
   | `MAILTRAP_FROM_EMAIL` | A sender on your verified domain, such as `hello@yourdomain.com`. This replaces `hello@demomailtrap.co`. |
   | `MAILTRAP_FROM_NAME` | `Salo` by default. Set a different display name here if needed. |
   | `SUPABASE_SEND_EMAIL_HOOK_SECRET` | The full signing secret generated for the project's HTTP Send Email Hook, including the `v1,whsec_` prefix. |

3. Deploy the Next.js app to an HTTPS host. Set the hook URL to `https://<your-web-host>/api/auth/send-email` using the deployed host's domain, then enable the hook. Keep email confirmation enabled. Set the minimum password length to eight characters, with a six-digit OTP and a 600-second expiry.
4. Create an account in Salo Staging with an inbox you control, verify it, and sign in with the password. Then use **Forgot password?** to test recovery. Check delivery in [Mailtrap Email Logs](https://mailtrap.io/sending/email_logs).

## Enable additional sign-in options

- Enable [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [Facebook](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook) in the Supabase project with the provider credentials. Allow the exact callback `salo-staging://auth/callback` for staging and `salo://auth/callback` for release. For a separate Expo web preview, allow its origin followed by `/auth/callback`. The Next.js landing page is a separate app.
- Enable [phone sign-in](https://supabase.com/docs/guides/auth/phone-login) and configure an SMS provider in Supabase. An email-bound invite still requires the invited email to be verified on the signed-in account.
- Test native social sign-in on a Salo development or staging build. For a local visual preview of the account screens, open `/welcome` on the Expo web preview or choose **Preview welcome and sign-in** in the demo's Settings.

## Internal builds

Run EAS commands from `apps/mobile`. The `preview` profile builds a standalone demo with sample data. The `staging` profile installs as **Salo Staging** alongside the demo, uses the dedicated `salo-staging` Supabase project, and opens internal invite links with `salo-staging://`. Keep the EAS preview environment pointed at staging.

```sh
eas build --profile preview --platform android
eas env:exec preview "eas build --profile staging --platform android"
```

For a checkout without Git commits, set `EAS_NO_VCS=1` and `EAS_PROJECT_ROOT` to the absolute workspace root before running EAS Build.

Staging uses `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from EAS. Set up sign-in email delivery and verify a code arrives before inviting testers. Staging builds and database checks can run before email delivery is configured.

The `production` profile uses the EAS production environment. It requires a hosted Supabase URL, a client key, and `EXPO_PUBLIC_INVITE_ORIGIN` set to the public HTTPS invite site. For internal iOS builds, EAS also needs Apple signing credentials and registered test devices.

## Check the build

```sh
pnpm typecheck
pnpm test
pnpm --filter @salo/mobile export:native
pnpm --filter @salo/web build
```

The SQL integration checks under `supabase/tests` require PostgreSQL with the Supabase auth and storage schemas. Run them against a local test database with `psql -v ON_ERROR_STOP=1`. The Maestro flow in `.maestro/trip-funded.yaml` exercises the demo on an installed mobile build.
