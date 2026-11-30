import { useMutation } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Caption, ErrorText, Page, Title, TopBar } from '@/components/ui';
import { claimInvite } from '@/features/trips/api';
import { useRefreshTrips } from '@/features/trips/queries';
import { useAuth } from '@/lib/auth';
import { demoMode } from '@/lib/supabase';

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { session, loading, recovering } = useAuth();
  const refresh = useRefreshTrips();
  const valid = typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
  const mutation = useMutation({
    mutationFn: () => claimInvite(token),
    onSuccess: async trip => {
      await refresh();
      router.replace({ pathname: '/trip/[tripId]', params: { tripId: trip.id } });
    },
  });

  if (valid && recovering) return <Redirect href={{ pathname: '/forgot-password', params: { next: `/invite/${token}` } }} />;

  return (
    <Page>
      <TopBar label="Trip invite" />
      <Title>You’re invited.</Title>
      {!valid ? <ErrorText>This invite link is incomplete. Ask the organizer for a new one.</ErrorText>
        : demoMode ? <Caption>Connect Salo to a backend to accept a real invite.</Caption>
        : <><Caption>Use the email address your organizer invited to see your share.</Caption>
          <Button label={session ? 'Accept invite' : 'Sign in to accept'} busy={loading || mutation.isPending}
            onPress={() => session ? mutation.mutate() : router.push({ pathname: '/sign-in', params: { next: `/invite/${token}` } })} /></>}
      {mutation.error ? <ErrorText>{mutation.error.message}</ErrorText> : null}
    </Page>
  );
}
