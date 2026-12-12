# Tally Pay | Build tasks

**Submission: Tuesday, 15 December 2026 at 11:59 PM.** Aim to have the demo recorded on Monday so Tuesday is for fixes and submission.

## First demo

One OAU shuttle route and fare. A student pays through Novac, gets one QR ticket after the backend verifies the payment, and boards when a driver scans it. A second scan shows **Already used**. Label any sample route or fare as demo data.

## Work split

| Owner | Deliverable |
| --- | --- |
| Zabdiel | Own frontend and backend: rider screens, Novac checkout and verification, QR tickets, driver scanner, single-use redemption, and deployment. |
| Samuel | Confirm one campus route and fare, review the code, and test the student-to-driver flow now. Confirm the judging payment mode and own submission. |
| Victor | When available, run focused QA on pending payments, expired tickets, and repeat scans. Don't block the build on his availability. |

Samuel or Victor can prepare the PowerPoint and record the working demo. Prioritize the video and walkthrough over slides.

## Build order

- [x] **Saturday:** Scaffold the app, seed one demo route, and verify checkout-to-ticket issuance with mocked Novac responses on `dot/tally-pay`.
- [x] **Saturday:** Connect rider checkout and driver scanning. Verify the full mock flow in Chromium, including rejection of a second scan.
- [ ] **Next:** Samuel reviews the flow, confirms the OAU route and fare, and the team completes Novac signup when he is back.
- [ ] **Sunday:** Complete one real Novac **sandbox** checkout and deploy the demo. Samuel confirms whether test mode counts for judging or live keys are required.
- [ ] **Monday:** Rehearse and record the demo: successful checkout → verified ticket → first scan accepted → second scan rejected. Only add a small operator summary if the core flow already works.
- [ ] **Tuesday:** Check the repo and demo links from another account and submit the project name, what it does, the problem it solves, the repository, a live link if available, and the demo.

## Accounts and deployment

- Each teammate needs their own Novac account screenshot for registration. The app uses one merchant account's test keys, configured by Zabdiel. Live payments require a separate decision and an approved merchant account.
- Vercel hosts the Next.js frontend and API. Supabase hosts Postgres. Apply the database migration once, then configure `DATABASE_URL`, `TALLY_APP_ORIGIN`, `NOVAC_TEST_PUBLIC_KEY`, `NOVAC_TEST_SECRET_KEY`, and `TALLY_DRIVER_KEY` as server-side environment variables. No Vercel or Supabase personal access token is needed by the app.

## First API contract

| Endpoint | Result |
| --- | --- |
| `GET /api/routes` | Returns the demo route and fare. |
| `POST /api/payment-attempts` | Uses the server's fare, records a reference, and returns the Novac checkout URL. |
| `POST /api/payment-attempts/:reference/verify` | After the checkout return, checks Novac from the server. Returns pending, failed, or the verified ticket. |
| `POST /api/driver/scans` | Requires driver access and redeems a valid ticket at most once. |

Issue a ticket only after the Novac reference, requested amount, currency, and payment mode match the recorded transaction. Prevent duplicate ticket creation and make redemption a single database operation. The QR contains an opaque ticket ID, not personal or payment details. Keep provider keys in environment variables and out of Git and WhatsApp. [Novac verification docs](https://developer.novacpayment.com/docs/accept-payment/manage-payment/verify-transaction)

**Not needed for the first demo:** GPS tracking, multiple routes, analytics, elaborate onboarding, or polished animations.
