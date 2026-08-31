import { getCurrentProfile } from '@/lib/profile';

export default async function SuccessPage() {
  const profile = await getCurrentProfile();
  return profile.plan === 'pro' ? <h1>You are Pro</h1> : <p>Payment processing, refresh in a few seconds.</p>;
}
