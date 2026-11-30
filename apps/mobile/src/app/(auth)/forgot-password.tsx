import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Button, Caption, ErrorText, Loading, Page } from '@/components/ui';
import { AuthLink, AuthPage, CodeForm, EmailField, PasswordField, useAuthAction, useCodeCooldown } from '@/features/auth/AuthUi';
import { authDestination, normalizedEmail, validPassword } from '@/features/auth/inputs';
import { useAuth } from '@/lib/auth';

export default function ForgotPassword() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { session, loading, recovering } = useAuth();
  const [email, setEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [password, setPassword] = useState('');
  const action = useAuthAction();
  const cooldown = useCodeCooldown();
  const address = normalizedEmail(email);
  const signIn = () => router.replace({ pathname: '/sign-in', params: { next } });

  if (loading) return <Page><Loading /></Page>;
  if (session && !recovering) return <Redirect href={authDestination(next) as Href} />;

  function send(address: string) {
    void action.run(async auth => {
      const { error } = await auth.resetPasswordForEmail(address);
      if (error) throw error;
      setPendingEmail(address);
      cooldown.start();
    });
  }

  function save() {
    if (validPassword(password)) void action.run(auth => auth.updateUser({ password }));
  }

  if (recovering) {
    return (
      <AuthPage title="Choose a new password.">
        <PasswordField fresh value={password} onChangeText={setPassword} editable={!action.busy} onSubmitEditing={save} />
        <Caption>{password.length >= 8 && !validPassword(password) ? 'Use a shorter password.' : 'Use at least 8 characters.'}</Caption>
        {action.error ? <ErrorText>{action.error}</ErrorText> : null}
        <Button label="Save new password" busy={action.busy} disabled={!validPassword(password)} onPress={save} />
        <AuthLink label="Cancel password reset" disabled={action.busy} onPress={() => void action.run(async auth => {
          const { error } = await auth.signOut({ scope: 'local' });
          if (error) throw error;
          signIn();
        })} />
      </AuthPage>
    );
  }

  return pendingEmail ? (
    <AuthPage title="Check your email." detail={`If an account matches ${pendingEmail}, you’ll receive a reset code.`} back={signIn}>
      <CodeForm busy={action.busy} error={action.error} cooldown={cooldown.seconds}
        onResend={() => { if (!cooldown.seconds) send(pendingEmail); }}
        onVerify={token => void action.run(auth => auth.verifyOtp({ email: pendingEmail, token, type: 'recovery' }))}
        changeLabel="Change email" onChange={() => { setPendingEmail(''); action.setError(''); }} />
    </AuthPage>
  ) : (
    <AuthPage title="Reset your password." detail="Enter your email to request a reset code." back={signIn}>
      <EmailField value={email} onChangeText={setEmail} editable={!action.busy}
        onSubmitEditing={() => { if (address) send(address); }} />
      {action.error ? <ErrorText>{action.error}</ErrorText> : null}
      <Button label="Send reset code" busy={action.busy} disabled={!address} onPress={() => { if (address) send(address); }} />
    </AuthPage>
  );
}
