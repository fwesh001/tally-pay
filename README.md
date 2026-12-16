# Tally Pay

OAU Builders Jam prototype for shuttle fare payment and single-use boarding tickets. Passengers choose a direction on an OAU route and see the fare before paying. Checkout and verification use Novac **test mode** only; no real fares are collected. It issues single-use QR tickets that can be redeemed on the sandbox driver page.

## Run it

Use Node.js 22 or later, npm, and a development PostgreSQL database.

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local`. Set `DATABASE_URL` (use a test database and SSL for remote Postgres), `TALLY_APP_ORIGIN` (the exact URL the browser opens), your **Novac test** public and secret keys, and `TALLY_DRIVER_KEY`. Generate that separate driver key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Never put the secret key in the repo, a `NEXT_PUBLIC_` variable, or WhatsApp.
3. Run `npm run db:migrate` to create the isolated `tally_pay` schema, enable boarding codes, and seed the OAU fare list.
4. Run `npm run dev`, open the URL you set, choose **Get a ticket** or open `/passenger`, and use only Novac's test checkout methods. Return in the same browser session and choose **Check payment status**. The return URL does not itself authorize a ticket.

`npm run typecheck`, `npm test`, and `npm run build` run without merchant keys. The test suite uses PostgreSQL semantics through PGlite and a mocked Novac response; it does not send a payment. A real Novac sandbox run is a separate check.

Run the whole passenger-to-driver flow without a Novac account:
```sh
npx playwright install chromium
npm run build
npm run test:browser
```
The browser test starts a loopback-only app with a fresh test database and intercepted Novac responses. It verifies the passenger QR, uses that QR as a synthetic camera input, and checks repeat redemption. It uses no real credentials or payments. The mock is a test fixture, not a public app mode.

## Frontend and driver contract

| Request | Contract |
| --- | --- |
| `GET /api/routes` | `{ routes: [{ id, origin, destination, fareMinor, currency, isDemo }], pendingDestinations: [{ origin, destination }] }`. For NGN, 100 minor units = ₦1. |
| `POST /api/payment-attempts` | JSON: `{ routeId, buyer: { firstName, lastName, email } }`. The server chooses the fare. A successful request returns `{ reference, checkoutUrl, fareMinor, currency, mode }` and sets an HttpOnly checkout-session cookie. |
| `GET /payment/return?reference=...` | Displays the verification screen. Any status in the URL is ignored. |
| `POST /api/payment-attempts/:reference/verify` | Same-origin request in the browser session that started checkout. Returns `{ status: "pending" }`, `{ status: "failed" }`, or `{ status: "verified", ticket: { id, boardingCode, expiresAt, redeemedAt, origin, destination, fareMinor } }`. Follow that status or show the returned error. |
| `POST /api/driver/scans` | Same-origin JSON: `{ ticketId }` (QR UUID or six-character boarding code), using the full QR, the original checkout session for a short code, or an authorized operator. Outcomes include accepted (200), used (409), expired (410), unknown (404) and short-code cooldown (429). |

Customer names and emails are passed to hosted checkout and not stored by Tally Pay. The backend checks reference, fare, currency, and test mode against the recorded attempt. Verification and a database uniqueness rule issue at most one ticket for the same payment. Tickets expire two hours after issuance.

### Try the sandbox flow

1. Open the [passenger page](https://tally-pay-five.vercel.app/passenger), pick **SUB → Market**, and pay with Novac's test checkout. Return to Tally Pay, verify payment, and open the ticket.
2. Open the [same driver page](https://tally-pay-five.vercel.app/driver). Scan the ticket QR from another device, or copy the six-character code and paste it in the same browser you used to pay. No driver key is needed for this sandbox flow.
3. Select **Redeem ticket** for manual entry and look for **Boarding accepted**. Redeem the same ticket again to see **Already used**.

The camera feed stays in the browser and turns off after the scan. Operators who need to type a passenger's code on a separate device can use `/driver?mode=key` with their private key. After eight unknown operator codes in a minute, operator code entry pauses briefly; QR remains available. Do not publish the key.

### Demo driver sign-in

Open `/driver?mode=account` to show a single named test profile approved by the Tally Pay team. Sign in off camera using the existing `TALLY_DRIVER_KEY`, then record the signed-in view. An expiring browser session handles scans without sending the key on every request. Sign out after the demo. The operator-key flow is also available at `/driver?mode=key`.

This is a test profile, not school-authorized driver enrollment. It adds no public signup, pilot approvals, personal driver records, or route assignment.

Live charges, payment reversals/refunds, merchant onboarding, deployment, and webhooks are outside this test-only milestone. Check the organizers' test-payment requirements before building the judged demo.

[Team tasks](task.md) · [Novac checkout](https://developer.novacpayment.com/docs/accept-payment/checkout/create-checkout-with-transaction-reference) · [Novac verification](https://developer.novacpayment.com/docs/accept-payment/manage-payment/verify-transaction)

### Enable boarding codes on an existing deployment

In the **Tally Pay** Supabase SQL Editor, run [`db/002_boarding_codes.sql`](db/002_boarding_codes.sql) once after `001_init.sql`. The change is additive, safe to rerun, and does not need a redeploy. The app keeps issuing and accepting QR tickets before the update. A passenger with an unexpired, unused ticket can recheck payment in their original checkout browser to see its new boarding code; already-downloaded QR tickets still work unchanged.

### Install the OAU fare list on an existing deployment

Run `npm run db:migrate` against the **Tally Pay** database. For an existing installation already on migration 004, apply only [`db/005_confirmed_oau_fares.sql`](db/005_confirmed_oau_fares.sql). The fare table has 54 priced directions: the original 32 and 22 newly confirmed directions. No unlisted return routes are inferred. The 22 additional directions show as **Fare pending** until the migration runs. Existing tickets and recorded prices are not changed.

Built for the GDGOAU Builders Jam Hackathon
