import Stripe from 'stripe';
import { db } from '@/lib/db';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export default async function SuccessPage({ searchParams }: { searchParams: { session_id: string } }) {
  const { session_id } = await searchParams;
  const session = await stripe.checkout.sessions.retrieve(session_id);
  if (session.payment_status === 'paid') {
    await db.user.update({ where: { id: session.client_reference_id! }, data: { plan: 'pro' } });
  }
  return <h1>Thanks!</h1>;
}
