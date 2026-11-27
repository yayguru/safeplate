# SafePlate

**Allergy-safe table menus. Order as a table, split the bill in Pi.**

Scan the QR on a restaurant table. Every dish tells you, in your language, whether it is safe for *your* allergies. Everyone at the table adds to one shared basket, the kitchen gets an allergy alert without anyone's name on it, and each guest pays their part in Pi: their own items, an equal split, or the whole bill.

- Live demo (simulated Pi, nothing moves): **https://safeplate.merjkerm.workers.dev**
- Demo table: https://safeplate.merjkerm.workers.dev/r/lumen-kitchen?t=4
- Demo kitchen screen: https://safeplate.merjkerm.workers.dev/k/lumen-kitchen
- Built for the [Pi Next hackathon](https://minepi.com/pi-next/) (deadline 5 Jan 2027, 23:59 PST)

![Menu](docs/preview/03-menu.png)

## Why this app

Food allergies are common (US surveys put it at roughly 1 in 10 adults), and restaurant meals are a well-known source of accidental reactions. The usual fixes (asking the waiter, a laminated allergen chart in one language) break down in busy places and for travellers. Pi has a global user base that travels and eats out, and Pi needs places where people *spend* Pi on everyday things.

SafePlate gives both sides a reason to come back:

| Who | What they get | Why they return |
|---|---|---|
| Diner | An **allergy passport** tied to their Pi account. Set it once; every SafePlate venue filters its menu for them. | The passport goes with them to every venue. |
| Group of friends | One table basket, rounds to the kitchen, and a fair split in Pi with no maths | Every meal out with friends |
| Venue | Menu with the 14 EU allergens, printable table QR codes, a kitchen screen with allergy alerts, and Pi payments that land in the venue wallet | Daily operations |

## How Pi is used

- **Pi Authentication only.** `Pi.authenticate(['username','payments'], onIncompletePaymentFound)`. The access token is verified on the server with `GET /v2/me` before a session is issued. No other login exists.
- **Pi payments (U2A), done by the book.** `Pi.createPayment` → `onReadyForServerApproval` → server checks the payment with `GET /v2/payments/{id}` and calls `POST /v2/payments/{id}/approve` → user signs in the Pi wallet → `onReadyForServerCompletion` → server calls `POST /v2/payments/{id}/complete` with the txid, then marks the share paid.
- **The server decides the amount.** The client only sends a split mode (`mine` / `equal` / `full`) and a preset tip (0/5/10/15%). The server computes the share in integer milli-Pi. At approval it checks that the payment belongs to the signed-in user, that the amount matches the share exactly, and that the balance still allows it, so two people can't both pay the whole bill.
- **Incomplete payments are recovered.** Payments reported by `onIncompletePaymentFound` are completed if they have a txid, or cancelled if they don't.
- **Pi only.** Prices are in Pi. No fiat, no other tokens.
- **PiNet-ready.** Menus and the allergy check work without signing in (`POST /api/r/:slug/check`), so a PiNet link or a phone camera shows a useful menu. Sign-in is only needed to order and pay, which is the flow PiNet's guidelines describe.

## Mainnet Listing checklist

| Requirement | Status |
|---|---|
| Fully functional app, professional UI | Done. Mobile-first, keyboard and screen-reader friendly, 5 languages (en, es, vi, zh, ko) |
| Only Pi Authentication | Done |
| Pi-only transactions | Done |
| No redirection to external sites | Done. Everything happens in-app |
| Limit data collection | Done. Pi UID, username, allergy choices, orders. No email or phone |
| Domain must not start with "pi" / trademark | `safeplate…`. Venue slugs starting with `pi-` are rewritten. Own colours, own logo |
| Privacy policy | [/privacy](https://safeplate.merjkerm.workers.dev/privacy) |
| Developer KYC | To do by the team lead in the Pi app before listing |
| PiNet subdomain | Set in the Developer Portal once the app is listed |

## Architecture

```
Pi Browser ──► Cloudflare Worker (one file)
  index.html, app.js          ├─ /api/*  JSON API (worker/src/api.ts)
  pi-sdk.js (Pi SDK)          ├─ /qr/:venue/:table.svg  table QR codes
                              └─ D1 (SQLite): users, sessions, passports, venues,
                                 dishes, bills, items, rounds, shares
Worker ──► api.minepi.com/v2 (Server API Key, server-side only)
```

- `worker/src/api.ts`: routes, payment validation, bill settlement
- `worker/src/pi.ts`: `LivePlatform` (Pi Platform API) and `MockPlatform` (public demo only)
- `worker/src/money.ts`: integer milli-Pi maths and bill splits
- `worker/src/allergens.ts`: the 14 EU allergens, diets, and the safety verdict
- `public/`: the app, with no framework and no build step

**Demo mode.** Until the Pi app is registered, the public demo runs with `PI_MODE=mock`: a stand-in wallet sheet follows the exact `Pi.createPayment` callback order, and a mock platform plays Pi's servers. Mock tokens and mock endpoints return 401/404 in live mode (covered by tests).

## Run it

```bash
npm install
npm test                 # 15 tests: allergen verdicts, split maths, full table flow,
                         # tampered amount, wrong user, wrong txid, double payment,
                         # incomplete-payment recovery, owner-only kitchen, live Pi API calls
npm run dev              # http://localhost:8787, mock Pi mode, in-memory DB
python3 tools/e2e.py http://localhost:8787   # browser walk-through (Playwright)
npm run bundle           # release/worker.js for Cloudflare
```

## Going live on Pi Testnet

1. In the Pi Browser, open the Developer Portal and register **SafePlate** on **Pi Testnet**. Set the app URL to the deployed Worker.
2. Copy the validation key, then set it as the `PI_VALIDATION_KEY` var (served at `/validation-key.txt`).
3. `wrangler secret put PI_API_KEY` (the Server API Key; it never reaches the client).
4. Set `PI_MODE=live` and keep `PI_SANDBOX=1` while testing in `sandbox.minepi.com`.
5. Make a Test-π payment from the Pi Browser and check the txid in the Pi Block Explorer.

## Privacy

Allergy information is health data. It is stored only to filter menus for the diner. It reaches the kitchen only as an anonymous, per-round list, and only if the diner allows it (on by default, switchable in the passport). See [/privacy](public/privacy.html).

## License

MIT
