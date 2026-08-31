import Stripe from 'npm:stripe@14';
const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const body = await req.text();
  const signature = req.headers.get('Stripe-Signature')!;
  const event = await stripe.webhooks.constructEventAsync(
    body,
    signature,
    Deno.env.get('STRIPE_WEBHOOK_SECRET')!,
    undefined,
    cryptoProvider,
  );
  if (event.type === 'checkout.session.completed') {
    // fulfil
  }
  return new Response(JSON.stringify({ received: true }));
});
