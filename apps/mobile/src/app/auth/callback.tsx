import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, ErrorText, Loading, Page, Wordmark } from '@/components/ui';
import { completeSocialSignIn, pendingSocialDestination } from '@/features/auth/oauth';

export default function AuthCallback() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    if (typeof code !== 'string' || !code) { setError('Sign-in couldn’t be completed. Try again.'); return; }
    void completeSocialSignIn(code).then(
      next => { if (current) router.replace(next as Href); },
      () => { if (current) setError('Sign-in couldn’t be completed. Try again.'); },
    );
    return () => { current = false; };
  }, [code, router]);

  return (
    <Page>
      <Wordmark />
      {error ? <>
        <ErrorText>{error}</ErrorText>
        <Button label="Back to sign-in" onPress={() => void pendingSocialDestination().then(next => router.replace({ pathname: '/sign-in', params: { next } }))} />
      </> : <Loading />}
    </Page>
  );
}
