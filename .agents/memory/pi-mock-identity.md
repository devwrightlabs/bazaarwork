---
name: Mock Pi identity ↔ seed alignment
description: How mock auth derives user identity and what must stay in sync (seed, Login demo accounts) so demo sign-in resolves to real profiles.
---

# Mock Pi identity must align across seed, login, and demo accounts

The mock Pi auth provider derives a **deterministic** Pi UID from the chosen username:
`piUid = "mock_" + username` (lowercased, stripped to `[a-z0-9_]`). Login resolves a user by
`getUserByPiUid(piUid)` and creates one only if none exists.

**Rule:** anything that pre-creates users (the seed) MUST use the same `mock_<username>` piUid,
and any hardcoded "demo account" usernames on the Login page MUST be real seeded usernames.

**Why:** if the seed uses a different piUid prefix (e.g. `seed_<username>`), signing in as that
username does NOT match the seeded row — it silently creates a *second*, empty, non-seller account
with the same username (username is not unique). The user then sees no gigs/orders and seller-only
actions 403 ("Only the seller can do that") because the order's sellerId points at the seeded row,
not the logged-in duplicate. Same failure if Login lists demo usernames that were never seeded.

**How to apply:** when changing seed identity or the mock auth UID scheme, keep them in lockstep,
and re-seed. The seed clears prior demo data with `TRUNCATE gigs CASCADE` (cascades to orders/escrow/
reviews) then `DELETE FROM users WHERE pi_uid LIKE 'mock_%' OR 'seed_%'` — deletable only because the
cascade already removed FK-restricted orders.
