# SafePlate — progress (Pi Next, due 6 Jan 2027 08:59 CET)

## Done (27 Nov 2026)
- [x] Full app: allergy passport, multilingual menu (5 languages) with verdicts, shared table basket, rounds, kitchen screen with anonymous allergy alerts, split bill (mine/equal/full + tip), owner menu editor, QR codes, privacy/terms
- [x] Pi integration code: SDK 2.0 sandbox, `/v2/me` token check, approve/complete/incomplete/cancel with server-side amount and balance checks (`worker/src/pi.ts`, `worker/src/api.ts`)
- [x] Mock mode for the public demo (simulated sign-in + wallet). Mock endpoints are off in live mode
- [x] 15 tests (`npm test`), tsc clean, browser e2e (`tools/e2e.py`) passes locally and on prod
- [x] Live demo: https://safeplate.merjkerm.workers.dev (Cloudflare Worker + D1, mock mode)
- [x] Public repo, README, MIT, logo, 8 preview images
- [x] Demo video 1:50 (`media/safeplate-demo.mp4`, not in git; built with `tools/video/*`)
- [x] SUBMIT.md (every form field)

## Blocked on OPDE (≈1 h of his time)
1. Pi Browser → create a Pi account (if he has none) → Pi KYC (needed for Mainnet listing and for prizes)
2. https://developers.minepi.com/hackathon/register → register for Pi Next (Hackathon tab)
3. Pi Browser → `pi://develop.pinet.com` → New App "SafePlate", **Testnet**, URL https://safeplate.merjkerm.workers.dev → copy the **validation key** (safe to share with the agent) → set the **Server API Key** himself in Cloudflare → Workers → safeplate → Settings → Variables → *Secret* `PI_API_KEY` → set up the app wallet (testnet)
4. Upload `media/safeplate-demo.mp4` to YouTube as **Public** and give the link back

## Remaining work (≈30–35 h)
- [ ] Go live on testnet (2 h after step 3): set `PI_VALIDATION_KEY`, `PI_MODE=live` (`python3 tools/make-deploy-call.py live`), open the app in the Pi Browser sandbox, do a real **Test-π** payment and check the txid on the testnet block explorer
- [ ] Fix whatever the real SDK flow shows (incomplete-payment recovery, `Pi.authenticate` scopes, popup timing) (3–4 h)
- [ ] Re-record the video in the Pi Browser with the real wallet; replace the "simulated" line (3 h)
- [ ] Clean prod demo data left by e2e (table 4 bill, venue `pita-co`, a "Cooking" round): reset D1 or add `/api/demo/reset` (1 h)
- [ ] Owner dishes: auto-translate name/description into the 5 languages (owner-reviewed) (3 h)
- [ ] Venue payouts: app wallet → venue wallet via A2U (Pi backend SDK) with a daily batch and owner statement (6 h)
- [ ] Diner retention: passport history, "venues I visited", safe-dish favourites; Pi Notification Center "your round is ready" (5 h)
- [ ] Owner onboarding: import a menu from a photo or text paste with allergen suggestions (owner confirms) (4 h)
- [ ] Accessibility audit (contrast, focus order, screen reader labels, 200 % zoom) and Lighthouse pass (2 h)
- [ ] Mainnet: separate Mainnet app in the portal (needs OPDE KYC + mainnet wallet), PiNet subdomain (not starting with "pi"), listing checklist review (2 h + OPDE)
- [ ] Optional midpoint submission (details arrive by email after registration)
- [ ] Final submission in the Developer Web Console by **6 Jan 2027 08:59 CET**: OPDE submits

## Rules guardrails
Testnet/sandbox only until OPDE says otherwise; no real Pi moves. Never Pi logo/purple-gold; name stays "SafePlate" (never "Pi SafePlate").
