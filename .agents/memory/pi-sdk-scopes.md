---
name: Pi SDK scope separation (auth vs payments)
description: Why login uses username scope only and where the payments scope must be requested.
---

# Pi SDK: username scope for login, payments scope at funding time

Sign-in (`getLoginPayload` in `src/lib/pi.ts`) calls `Pi.authenticate(['username'])` only.
Pi's payment capability is gated on the `payments` permission, so the live escrow funding
path (`fundEscrowPayment`) must call `await Pi.authenticate(['payments'], ...)` (after awaiting
`Pi.init`) right before `Pi.createPayment(...)`.

**Why:** if `payments` is never granted, `Pi.createPayment` is denied and live U2A escrow
funding silently breaks. The two scopes are decoupled on purpose so login stays minimal.

**How to apply:** never assume one `authenticate` call covers both. Always treat `Pi.init` as a
Promise and await it before any `authenticate`. If you change the login scope, do not fold
`payments` back in just to make funding work — keep the payment-consent step at funding time.
