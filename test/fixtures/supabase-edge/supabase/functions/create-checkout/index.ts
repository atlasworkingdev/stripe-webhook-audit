import Stripe from 'npm:stripe@14';
const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);

Deno.serve(async () => {
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{ price: 'price_1', quantity: 1 }],
    success_url: 'https://example.com/done',
  });
  return Response.json({ url: session.url });
});
