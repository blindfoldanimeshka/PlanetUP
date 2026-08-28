# ADR-0004: Email-only notifications on RF VPS; MinIO + domain origin migrated

## Status

Accepted — implemented August 2026.

## Context

The site was migrated to a new RF VPS (94.228.166.220) running the full docker-compose
stack (nginx + Express site + MinIO), with the domain `planetaup.ru` origin moved from the
old server's cloudflared tunnel to the new VPS. Two facts drove the notification change:

1. **Telegram is blocked in the RF region.** `api.telegram.org` is unreachable from RF, so
   the submit-form's notification path (3 retries of HTML + 3 retries of plain-text = 6 hung
   fetches) exceeded the nginx timeout and produced **504 timeouts** — real bookings were
   being lost.
2. **Resend (email) is reachable from RF** (verified HTTP 200). Email is therefore the only
   reliable outbound notification channel.

## Decision

- **Moved the live site + data to the new RF VPS** (94.228.166.220); `planetaup.ru` DNS
  origin now points there (Cloudflare proxied → A record to the VPS IP, TLS terminated by
  Cloudflare).
- **Removed Telegram entirely:** deleted the Telegram notification code from
  `api/submit-form.ts`, archived it to `deprecated/telegram-notification.ts`, moved
  `scripts/telegram-test.mjs` → `deprecated/`, removed `TELEGRAM_*` from env templates and
  compose, and removed Telegram from docs and tests.
- **Notifications are email-only via Resend.** `api/submit-form.ts` sends one email to
  `NOTIFICATION_EMAIL`; the form still persists every submission to MinIO (`state/submissions.json`)
  for the `/admin` panel.
- **Migrated MinIO data** (real `state/content.json`, `state/manifest.json`,
  `state/submissions.json`, and all `cms/*` images) from the OLD server's bucket to the NEW
  bucket, preserving paths. The old server is kept running, untouched, as a fallback.

## Consequences

**Positive:**
- Submissions no longer hang: no Telegram fetch means submit-form returns 200 in well under
  the nginx timeout, and email + persistence still work.
- Single, dependable outbound channel (Resend) that is reachable from the RF region.
- Real CMS content and images now served from the new VPS over `https://planetaup.ru`.
- No Telegram credentials remain in the deployed env (`TELEGRAM_*` removed), so no latent
  504 risk from stale creds.

**Negative / notes:**
- Losing Telegram means admins no longer get an instant push notification; email is the sole
  channel. Set a real `NOTIFICATION_EMAIL` (the old server's value was empty).
- The old server remains live only as a rollback path until the new one is confirmed stable;
  decommissioning it (stopping `planetup_cloudflared`) is an explicit, later step.
- `deprecated/` holds archived Telegram code and is intentionally not referenced by any live
  code and not type-checked by the build.

## Migration Notes

- Deploy transport: freshly built `dist/` + current working tree → `tar` → `scp` → extract
  over `/opt/planetup/` on the new VPS → `docker compose --env-file .env.docker up -d --build site`.
- New VPS env keeps `MINIO_PUBLIC_URL=https://planetaup.ru/storage/planetup` so admin uploads
  produce `https` image URLs (no mixed content behind Cloudflare).
- Rollback: revert the Cloudflare record to the old tunnel CNAME — the old server is
  untouched and still live.
