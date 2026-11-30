import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button, ErrorText } from '@/components/ui';
import { AuthGate, AuthLink, AuthOptions, AuthPage, EmailField, PasswordField, useAuthAction } from '@/features/auth/AuthUi';
import { normalizedEmail } from '@/features/auth/inputs';
import { startSocialSignIn } from '@/features/auth/oauth';

export default function SignIn() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const action = useAuthAction();
  const address = normalizedEmail(email);

  function submit() {
    if (address && password) void action.run(auth => auth.signInWithPassword({ email: address, password }));
  }

  return (
    <AuthGate next={next}>
      <AuthPage title="Sign in."
        detail={typeof next === 'string' && next.startsWith('/invite/') ? 'Use the email address your organizer invited.' : 'See what’s due and settle up with your barkada.'}>
        <EmailField value={email} onChangeText={setEmail} editable={!action.busy} />
        <PasswordField value={password} onChangeText={setPassword} onSubmitEditing={submit} editable={!action.busy} />
        <AuthLink label="Forgot password?" disabled={action.busy}
          onPress={() => router.push({ pathname: '/forgot-password', params: { next } })} />
        {action.error ? <ErrorText>{action.error}</ErrorText> : null}
        <Button label="Sign in" busy={action.busy} disabled={!address || !password} onPress={submit} />
        <AuthOptions busy={action.busy} onSocial={provider => void action.run(() => startSocialSignIn(provider, next))}
          onPhone={() => router.push({ pathname: '/phone-sign-in', params: { next } })} />
        <AuthLink label="New to Salo? Create an account" disabled={action.busy}
          onPress={() => router.push({ pathname: '/sign-up', params: { next } })} />
      </AuthPage>
    </AuthGate>
  );
}
