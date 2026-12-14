# Tally Pay | Progress and roadmap

**Last updated: 14 December 2026.** [Builders Jam submission](https://build.gdgoau.com/submit): Tuesday, 15 December at 11:59 PM, per the organizer schedule. Aim to record the demo on Monday so Tuesday is for fixes and submission.

[Live demo](https://tally-pay-five.vercel.app/) · [Driver scanner](https://tally-pay-five.vercel.app/driver) · [Setup and API docs](README.md)

## Built and verified

- [x] **Passenger checkout:** choose a route and see its fare before checkout and pay through Novac test mode. The backend checks the payment reference, fare, currency and mode before issuing a ticket. A verified payment issues at most one ticket.
- [x] **Boarding pass:** one downloadable PNG with a QR and a short boarding code. The passenger can copy the code. The long ticket ID isn’t shown.
- [x] **Driver scanner:** scan the QR or type/paste the six-character code. Both check the same ticket. A second redemption is rejected; expired tickets are not admitted. The demo uses a shared operator key; individual accounts aren’t built.
- [x] **Deployment:** Vercel serves the app and API; Supabase stores payment attempts and tickets. The boarding-code migration is applied. The app accepts **test payments only**.
- [x] **Verification:** Zabdiel completed a Novac sandbox checkout in the deployed app. The latest audited app passed 14 automated tests and the browser flow with mocked Novac, including replay rejection. The latest UI still needs a live two-phone rehearsal with the team.

## Before submission

**Demo payment mode confirmed (13 December):** Samuel confirmed that a Novac-verified sandbox payment counts for the Builders Jam demo. Use test mode for rehearsal and recording; no real money is required. This does not change the requirements for accepting real fares in a campus pilot.

| Priority | Owner | Remaining work |
| --- | --- | --- |
| Registration | Samuel | Confirm all three teammates are registered and have uploaded their own Novac account screenshots. |
| Demo accuracy | Samuel | Confirmed: the grouped destinations are separate stops, and the listed fare applies both ways. For recording, SUB ↔ Market is ₦100 each way. |
| First code fix | Zabdiel | Add server-side checkout rate limits and a cooldown per payment reference. Keep the same-payment retry path and show a clear retry message. Allow for students sharing one campus Wi-Fi IP. |
| Rehearsal and QA | Zabdiel + Samuel; Victor helps with QA | Run one sandbox checkout on a passenger phone, open the saved pass, and scan it on a driver phone. Try the short code against the same ticket and confirm it says **Already used**. Check an expired ticket and pending payment as well. No need for Victor to be available before starting. |
| Demo slides and recording | Victor | Use the [9-slide Tally Pay deck](docs/tally-pay-builders-jam-deck.pdf) as the visual and story reference for the three-minute demo. Capture the real sandbox checkout, boarding acceptance and rejection of the same QR on the second scan. Use slide 7 to recap the run, not as an operator dashboard. Show the actual route selection and fare from the deployed app. Use the deck as a storyboard; replace any sample route shown on a slide with the route you record. Keep the driver key off camera. |
| Submission and handoff | Samuel | Check the repository, live app and video links from a second account. Submit the project name, what it does, the problem it solves, the repo, the live URL and the demo. Slides are optional. |
| If there’s rehearsal time | Zabdiel | Add Content Security Policy in report-only mode first. Rehearse checkout, theme, QR camera and PNG download before enforcing it. Don’t change the security policy just before recording without a retest. |

GitHub access: the repo is public, so judges can open the code link without an invite. Victor has write access. A short demo can show the campus boarding problem, test payment, saved pass, successful scan and rejected repeat in that order.

### Driver sign-in for the recording

- Open [demo driver sign-in](https://tally-pay-five.vercel.app/driver?mode=account). Sign in with the existing demo access key **off camera**, then start the capture on **Signed in as Demo Driver**. Show the test-only badge before scanning. Keep the original scanner available for the backup recording.
- The Tally Pay team authorizes this one test account. It has no public signup or permission to accept real payments. For a campus pilot, ask OAU who already authorizes shuttle drivers and give that operator control of invitations and access. The school’s process has not been confirmed.

## Next builds for a real OAU pilot

1. **Approve a small pilot before onboarding drivers.** Start with one route, two or three drivers and one coordinator. Confirm who can approve the route and fare, whose merchant account receives the fares, who handles refunds and support, and which phones and connections drivers actually use.
2. **Invite-only driver accounts.** The coordinator approves drivers and assigns a route. Give each driver a single-use setup invitation and let them sign in with a passkey where supported, with coordinator-assisted recovery for a lost or shared phone. No public driver signup, long keys to type, or new passenger accounts. Verify permissions on the server, let the coordinator revoke access, record which driver redeemed each ticket, and throttle wrong codes per driver without locking out everyone. Keep QR and code tied to the same single-use ticket. Retire the shared key from the pilot deployment.
3. **Live payment readiness.** Keep test and live keys, records and deployment settings separate. The sandbox account and checkout do not prove that payouts are ready. The approved merchant needs [Novac’s live-account verification](https://developer.novacpayment.com/docs/getting-started/create-merchant-account); then validate live payment confirmation, duplicates, refunds/reversals, and settlement reconciliation. Agree who owns support and how the team turns off new checkouts if something goes wrong. Do not switch on real fares until those checks pass.
4. **Pilot operations.** Give the coordinator a small route and boarding summary. Plan for weak connectivity: passengers can save the pass, but drivers need a connection for the server to prevent duplicate boarding. Agree an operator fallback before launch. Leave GPS tracking, multiple routes and analytics until the first route works reliably.

## Deployment handoff

- Each teammate needs their own Novac account screenshot for registration; the demo app uses one merchant account’s test keys.
- Keep database, Novac and operator secrets server-side. See the [setup and migration instructions](README.md) for the required variables. The app does not need a Vercel or Supabase personal access token.
- The server, not the browser or Novac’s return redirect, authorizes ticket issuance. See the [API contract](README.md) and [Novac verification docs](https://developer.novacpayment.com/docs/accept-payment/manage-payment/verify-transaction).
