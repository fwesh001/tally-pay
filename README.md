# Tally Pay

OAU Builders Jam prototype for shuttle fare payment and single-use boarding tickets. This branch contains the Next.js scaffold, one demo route, Novac **test-mode** checkout and verification, and QR ticket issuance. The pickup route and fare are illustrative.

## Run it

Use Node.js 22 or later, npm, and a development PostgreSQL database.

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local`. Set `DATABASE_URL` (use a test database and SSL for remote Postgres), `TALLY_APP_ORIGIN` (the exact URL the browser opens), and your **Novac test** public and secret keys. Never put the secret key in the repo, a `NEXT_PUBLIC_` variable, or WhatsApp.
3. Run `npm run db:migrate` to create the isolated `tally_pay` schema and seed one route. Repeatable for this starting migration.
4. Run `npm run dev`, open the URL you set, and use only Novac's test checkout methods. Return in the same browser session and choose **Check payment status**. The return URL does not itself authorize a ticket.

`npm run typecheck`, `npm test`, and `npm run build` run without merchant keys. The test suite uses PostgreSQL semantics through PGlite and a mocked Novac response; it does not send a payment. A real Novac sandbox run is a separate check.

## Frontend and driver contract

| Request | Contract |
| --- | --- |
| `GET /api/routes` | `{ routes: [{ id, origin, destination, fareMinor, currency, isDemo }] }`. For NGN, 100 minor units = ₦1. |
| `POST /api/payment-attempts` | JSON: `{ routeId, buyer: { firstName, lastName, email } }`. The server chooses the fare. A successful request returns `{ reference, checkoutUrl, fareMinor, currency, mode }` and sets an HttpOnly checkout-session cookie. |
| `GET /payment/return?reference=...` | Displays the verification screen. Any status in the URL is ignored. |
| `POST /api/payment-attempts/:reference/verify` | Same-origin request in the browser session that started checkout. Returns `{ status: "pending" }`, `{ status: "failed" }`, or `{ status: "verified", ticket: { id, expiresAt, redeemedAt } }`. Follow that status or show the returned error. |
| `POST /api/driver/scans` | Not implemented in this slice. The QR value is the ticket UUID only. Driver authentication and redemption belong to Victor's slice. |

The demo pages are unstyled integration screens for Samuel to replace. Customer names and emails are passed to hosted checkout and not stored by Tally Pay. The backend checks reference, fare, currency, and test mode against the recorded attempt. Verification and a database uniqueness rule issue at most one ticket for the same payment. Tickets expire two hours after issuance.

For the scanner, use one authenticated operation that only changes a verified, unexpired ticket whose redemption timestamp is empty. A repeated scan should return **Already used**. Do not expose the database credentials or write directly from the browser.

Live charges, payment reversals/refunds, merchant onboarding, deployment, webhooks, and driver redemption are outside this test-only milestone. Check the organizers' test-payment requirements before building the judged demo.

[Team tasks](task.md) · [Novac checkout](https://developer.novacpayment.com/docs/accept-payment/checkout/create-checkout-with-transaction-reference) · [Novac verification](https://developer.novacpayment.com/docs/accept-payment/manage-payment/verify-transaction)
