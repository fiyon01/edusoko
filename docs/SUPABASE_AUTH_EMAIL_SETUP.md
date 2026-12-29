# Supabase Auth Email Delivery — EduSoko

This checklist separates email delivery from confirmation-link routing. A correct callback route does not make Supabase send mail if the project email provider is unavailable or rate-limited.

## 1. Configure the production site URL

In Supabase Dashboard → Authentication → URL Configuration:

- Set Site URL to the deployed EduSoko origin (no trailing slash).
- Add the deployed callback URL: `https://edusoko.vercel.app/auth/callback`.
- Add `http://localhost:3000/auth/callback` only for local development.
- Do not use localhost as the production Site URL.

Set `NEXT_PUBLIC_SITE_URL=https://edusoko.vercel.app` in the Vercel Production environment (and Preview only if you want preview deployments to send confirmation links to their own origin). The signup page pins the production callback to `https://edusoko.vercel.app` and uses the browser origin for local/preview development. Redeploy after changing environment variables.

## 2. Configure actual email delivery

In Supabase Dashboard → Project Settings → Auth / SMTP Settings (menu labels can vary):

- For production, configure a real SMTP provider and verify the sender domain.
- Set a sender name such as EduSoko and a sender address on the verified domain.
- Check provider credentials, sender verification, quotas, suppression/bounce lists and delivery logs.
- Supabase's built-in email service is intended for development/testing and has restrictive delivery limits; it is not a dependable production mail service.

## 3. Install the branded confirmation template

The ready-to-paste HTML is in `supabase/email-templates/confirm-signup.html`.

In Supabase Dashboard → Authentication → Email Templates → Confirm signup:

1. Set the subject to `Confirm your EduSoko email address`.
2. Replace the message body with the complete contents of that HTML file.
3. Save the template and send a fresh signup test.
4. Keep `{{ .ConfirmationURL }}` as the confirmation link. Do not replace it with `{{ .SiteURL }}`.

The design uses EduSoko's navy, green and orange palette and the same shopping-cart/book symbol and wordmark used by the site header. The logo is served from `https://edusoko.vercel.app/edusoko-email-logo.svg`; deploy the branch before testing the email so that this asset is publicly available. Some email clients block remote images until the recipient allows them, so the image includes `EduSoko` alt text. The template also includes a clear confirmation button, fallback link and short security note. The app requests `/auth/callback`; that route exchanges the confirmation code for a session and redirects to the buyer or seller destination.

## 4. Make the sender name say EduSoko

In Supabase Dashboard → Project Settings → Auth / SMTP Settings:

- Configure a production SMTP provider.
- Use a sender name of `EduSoko` and a sender address on a domain verified with that provider.
- Complete the provider's domain authentication steps (typically SPF and DKIM).
- Send a test email and check the visible From name and inbox placement.

The HTML template changes the email's appearance, not the sender identity. Supabase's built-in email service may continue to display a Supabase-related sender name and is rate-limited; a verified custom SMTP sender is needed for a branded production From identity.

## 5. Diagnose a test signup

1. Use a fresh email address that has never registered on this Supabase project.
2. Submit signup and check Supabase Auth logs and email provider logs.
3. If Supabase reports a rate limit or SMTP error, fix provider settings first.
4. If an email is logged as sent but not received, check spam, bounces, suppressions and sender-domain authentication.
5. Open the link and confirm it lands on the deployed EduSoko domain, not localhost.
6. If the user already exists, use the app's resend confirmation action.

## 6. Important behaviour

- Existing accounts are not automatically re-confirmed by a code change.
- Notification preference settings do not themselves deliver email. Automated message/giveaway email notifications need a configured email provider and a server-side delivery job.
- Never expose SMTP credentials or Supabase service-role credentials in browser environment variables.
