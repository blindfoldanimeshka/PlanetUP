# ADR-0005: Telegram notifications back via Cloudflare Worker proxy

## Status

Accepted — implemented December 2026. Supersedes the "email-only" part of ADR-0004;
the reason for removing direct Telegram calls (RF block) still holds.

## Context

ADR-0004 removed Telegram notifications because `api.telegram.org` is unreachable from
the RF VPS and retries caused 504s on the booking form. The studio owner is not always
at the PC, so an instant push about a new booking is valuable. A Cloudflare Worker
(`tg-proxy`) can reach Telegram from outside RF and is reachable from the VPS
(verified: ~0.3 s from 94.228.166.220).

## Decision

- The booking form (`api/submit-form.ts`) sends **one** `POST` to the Worker
  (`/notify`, header `x-proxy-secret`) with a 2.5 s `AbortSignal.timeout`, no retries,
  after persistence and email; failures are logged and never change the 200 response.
- The Worker holds the bot token and default `CHAT_ID` as secrets and is no longer an
  open forwarder: only `POST /notify` with the shared secret is accepted.
- The message carries **minimal personal data** (152-ФЗ): status, name, phone and
  "Детали — в административной панели". Age, parent, injuries, experience and source
  stay in `/admin`.
- Telegram is optional: without `TELEGRAM_PROXY_URL`/`TELEGRAM_PROXY_SECRET` nothing is
  sent (local dev and tests keep the old behaviour).

## Consequences

- Admins get an instant Telegram message; email and the admin panel remain the source
  of truth. The form latency budget grows by at most 2.5 s only when the proxy is down.
- Two extra secrets on the server (proxy URL is not secret, proxy secret is) and three
  secrets in the Worker; changing the recipient is one Cloudflare secret edit.
- The Worker source is versioned at `infra/cloudflare/tg-proxy/worker.js`; runbook:
  `docs/runbooks/telegram-notifier.md`.
