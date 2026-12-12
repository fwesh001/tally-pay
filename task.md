# Tally Pay | Build tasks

**Submission: Tuesday, 15 December 2026 at 11:59 PM.** Aim to have the demo recorded on Monday so Tuesday is for fixes and submission.

## First demo

One OAU shuttle route and fare. A student pays through Novac, gets one QR ticket after the backend verifies the payment, and boards when a driver scans it. A second scan shows **Already used**. Label any sample route or fare as demo data.

## Work split (proposed)

| Owner | Deliverable |
| --- | --- |
| Zabdiel | Scaffold one Next.js + TypeScript app. Build the Postgres schema, server-side Novac checkout and verification, and ticket issuance. |
| Samuel | Confirm one campus route and fare. Sketch and build the student flow: choose ride → pay → see ticket. Confirm the judging payment mode and own the demo and submission. |
| Victor | Build the driver scanner and authenticated redemption flow. Check that a valid ticket works once and that pending, expired, and already-used tickets are rejected. |

## Build order

- [ ] **Saturday:** Scaffold the app, write the shared API contract, seed one route, and start Novac in test mode. Samuel can sketch in parallel; Victor can build against sample ticket states.
- [ ] **Sunday:** Get one verified payment to produce one boarding ticket. Connect the student ticket page and driver scanner. Ask at the AMA whether test-mode verification counts or whether live keys are required.
- [ ] **Monday:** Rehearse and record the demo: successful checkout → verified ticket → first scan accepted → second scan rejected. Only add a small operator summary if the core flow already works.
- [ ] **Tuesday:** Check the repo and demo links from another account and submit the project name, what it does, the problem it solves, the repository, a live link if available, and the demo.

## First API contract

| Endpoint | Result |
| --- | --- |
| `GET /api/routes` | Returns the demo route and fare. |
| `POST /api/payment-attempts` | Uses the server's fare, records a reference, and returns the Novac checkout URL. |
| `POST /api/payment-attempts/:reference/verify` | After the checkout return, checks Novac from the server. Returns pending, failed, or the verified ticket. |
| `POST /api/driver/scans` | Requires driver access and redeems a valid ticket at most once. |

Issue a ticket only after the Novac reference, requested amount, currency, and payment mode match the recorded transaction. Prevent duplicate ticket creation and make redemption a single database operation. The QR contains an opaque ticket ID, not personal or payment details. Keep provider keys in environment variables and out of Git and WhatsApp. [Novac verification docs](https://developer.novacpayment.com/docs/accept-payment/manage-payment/verify-transaction)

**Not needed for the first demo:** GPS tracking, multiple routes, analytics, elaborate onboarding, or polished animations.
