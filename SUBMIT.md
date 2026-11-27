# Pi Next — SafePlate submission sheet

Deadline: **Tue 5 Jan 2027 23:59 PST = Wed 6 Jan 2027 07:59 UTC = 08:59 Madrid/Warsaw (CET)**.
Where: Developer Web Console → Hackathon tab (https://developers.minepi.com/hackathon/register). One submitter per app (OPDE).
Track: **Pi App** (not SoloHost) → "SoloHost App ID": leave empty / N/A.

> The console form sits behind a Pi login, so its exact field labels weren't visible to me. Every field the public rules ask for is filled in below. Copy and paste them; if the form has an extra field, the long description usually covers it.

## Core fields

| Field | Value |
|---|---|
| App name (English) | SafePlate |
| Tagline (≤80) | Allergy-safe menus and group bills you split and pay in Pi. |
| Category | Food & Dining / Lifestyle / Commerce |
| App URL (testnet, today) | https://safeplate.merjkerm.workers.dev |
| App URL (mainnet, after OPDE registers it) | PiNet subdomain assigned by the Developer Portal, e.g. `safeplate.pinet.com` (must **not** start with "pi") |
| Source code | https://github.com/yayguru/safeplate (MIT) |
| Demo video (≤3 min, public) | **TODO OPDE:** YouTube link after upload of `media/safeplate-demo.mp4` (1:50) |
| Logo | `docs/logo-512.png` (teal plate + coral checkmark, no Pi logo or colours) |
| Preview images | `docs/preview/01-home.png`, `03-menu.png`, `06-basket.png`, `07-kitchen.png`, `09-wallet.png`, `10-paid.png`, `13-vietnamese.png`, `15-qr.png` |
| Privacy policy | https://safeplate.merjkerm.workers.dev/privacy |
| Terms | https://safeplate.merjkerm.workers.dev/terms |
| Team members | OPDE (solo): Pi username **TODO OPDE** |
| Pi features used | Pi Authentication (only login), Pi payments (U2A, server approve + complete), PiNet (menu + allergy check work without Pi Browser) |

## Short description (≈300 chars)
SafePlate is a QR menu for restaurants that is safe for people with food allergies, and the bill can be split and paid in Pi. Guests set an allergy passport once. Every menu shows each dish as safe, may contain traces, or contains, in 5 languages. Friends order together as one table. Each person pays their own share in Pi.

## Long description
**The problem.** Ordering with a food allergy abroad is stressful: the menu is in another language, the waiter is busy, and the kitchen gets the warning too late. Then, at the end, a group has to split one bill. Pioneers also have few everyday places where they can actually spend Pi.

**What SafePlate does.**
- *Allergy passport*: the 14 EU allergens plus vegan, vegetarian, no-alcohol and no-pork. Set it once and it follows you to every SafePlate venue.
- *Menus that check every dish for you*: each dish gets a verdict: Safe / May contain traces / Contains / Not for your diet. One tap hides everything unsafe. The menu comes in English, Spanish, Vietnamese, Chinese and Korean.
- *Order as a table*: friends scan the same QR code, add to one shared basket and send rounds to the kitchen.
- *Kitchen screen*: every round arrives with a red allergy alert. The alert lists the allergens but never the guest's name. Dishes that clash with a guest's passport are flagged ("CHECK: milk").
- *Split and pay in Pi*: pay for your items, an equal share or the whole bill, plus an optional 5/10/15 % tip. The server, not the phone, calculates and approves the amount. When the bill is fully paid, it closes itself.
- *For venues*: free to start. Create a venue, add dishes with allergens and traces, print a QR code for every table and run the kitchen screen.

**Who it's for.** Pioneers with allergies or diets, travellers, groups eating out, and small cafés and restaurants that want to accept Pi.

**How Pi is used.**
- Pi Authentication is the only login: no email and no password. The server verifies every token at `/v2/me`.
- Each share is a Pi payment (U2A). The server approves it only when the user, the amount and the open balance match. It then completes the payment with the blockchain txid, so double payment is impossible.
- Prices are shown only in Pi, and there are no external payment links.
- PiNet: anyone can open a venue's menu and run the allergy check in a normal browser, which brings new users into the Pi app.

**Long-term utility.** Diners come back because their passport goes with them to every venue. Venues use SafePlate every day for orders and the kitchen. Every bill is real Pi spending on Mainnet.

## Video coverage checklist (rules §"The video should cover")
- What the app is: 0:00–0:20
- Walkthrough: 0:20–1:25
- Who it's for and the problem: 0:00–0:15 and 1:25–1:40
- How Pi is used (auth, server-approved payment, txid): 0:39–1:20
- The demo uses simulated Pi sign-in and wallet (testnet keys pending). Re-record in the Pi Browser sandbox before the final submission (see PROGRESS.md).

## Developer Portal app registration (pi://develop.pinet.com in Pi Browser)
| Field | Value |
|---|---|
| App name | SafePlate |
| Description | the short description above |
| App network | Pi Testnet (now) → a separate Mainnet app later |
| Development URL | https://safeplate.merjkerm.workers.dev |
| App URL | https://safeplate.merjkerm.workers.dev |
| Validation key | the portal shows it → set it as the Worker variable `PI_VALIDATION_KEY` (served at `/validation-key.txt`) |
| Server API Key | the portal shows it → set it as the Worker **secret** `PI_API_KEY` (never paste it in chat) |
