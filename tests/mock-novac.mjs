// Loaded only by the loopback browser test, never by the deployed app.
const realFetch = globalThis.fetch;
const payments = new Map();
globalThis.fetch = async (resource, init) => {
  const url = new URL(typeof resource === 'string' || resource instanceof URL ? resource : resource.url);
  if (url.origin !== 'https://api.novacpayment.com') return realFetch(resource, init);
  if (url.pathname === '/api/v1/initiate' && init?.method === 'POST') {
    const request = JSON.parse(init.body);
    const reference = request.transactionReference;
    payments.set(reference, { amount: request.amount, checks: 0 });
    return Response.json({ status: true, data: {
      transactionReference: reference,
      paymentRedirectUrl: 'https://checkout.novacpayment.com/pay/fixture?reference=' + reference,
    } });
  }
  const ref = /^\/api\/v1\/checkout\/(tp[a-f0-9]{32})\/verify$/.exec(url.pathname)?.[1];
  if (ref && payments.has(ref)) {
    const payment = payments.get(ref);
    return Response.json({ status: true, data: {
      transactionReference: ref, status: payment.checks++ === 0 ? 'pending' : 'successful',
      amount: String(payment.amount), domain: 'test', currency: 'NGN',
    } });
  }
  throw new Error('Unexpected Novac fixture request');
};
