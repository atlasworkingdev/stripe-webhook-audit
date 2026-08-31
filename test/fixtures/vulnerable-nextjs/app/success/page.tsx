'use client';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function SuccessPage() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session_id');

  useEffect(() => {
    if (!sessionId) return;
    supabase.auth.getUser().then(({ data }) => {
      supabase.from('profiles').update({ is_pro: true }).eq('id', data.user?.id);
    });
  }, [sessionId]);

  return <h1>Welcome to Pro!</h1>;
}
