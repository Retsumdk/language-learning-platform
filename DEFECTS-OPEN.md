# Open findings — JOB-MWUWR68J-9SKMB (SaySo)

Working list. `KNOWN-DEFECTS.md` is the client-facing one. Format:
`id | severity | where | what is wrong | what passing looks like | who | since`

D-101 | P2 | backend/src/app.ts (`app.set("trust proxy", 1)`) + backend/src/middleware/rateLimit.ts | The limiter keys on `req.ip`, and with trust proxy set unconditionally a caller can rotate `X-Forwarded-For` to get a fresh 20-per-15-minute login bucket each time. Behind the hosted proxy the header is set by the proxy, so the exposure is a self-hosted install exposed directly. | Behind a proxy the header is honoured and a direct connection falls back to the socket address (e.g. `trust proxy` limited to the proxy's address, or the key built from a header allow-list); a test that sends two different forwarded addresses from one socket still shares a bucket when no proxy is configured. | LEAD | 2026-11-25
