import { createClient } from '@supabase/supabase-js';

const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function POST(req: Request) {
  const event = await req.json();

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      await admin.from('orders').update({ status: 'paid' }).eq('stripe_session_id', session.id);
      break;
    }
  }
  return new Response('ok');
}
