import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button, Caption, ErrorText, Field } from '@/components/ui';
import { AuthGate, AuthLink, AuthOptions, AuthPage, CodeForm, EmailField, PasswordField, useAuthAction, useCodeCooldown } from '@/features/auth/AuthUi';
import { normalizedEmail, validPassword } from '@/features/auth/inputs';
import { startSocialSignIn } from '@/features/auth/oauth';

export default function SignUp() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const action = useAuthAction();
  const cooldown = useCodeCooldown();
  const address = normalizedEmail(email);
  const ready = name.trim() && address && validPassword(password);
  const signIn = () => router.replace({ pathname: '/sign-in', params: { next } });

  function submit() {
    if (!ready || !address) return;
    void action.run(async auth => {
      const result = await auth.signUp({ email: address, password, options: { data: { display_name: name.trim() } } });
      if (result.error) throw result.error;
      if (!result.data.session) { setPendingEmail(address); cooldown.start(); }
    });
  }

  function resend() {
    if (cooldown.seconds) return;
    void action.run(async auth => {
      const { error } = await auth.resend({ type: 'signup', email: pendingEmail });
      if (error) throw error;
      cooldown.start();
    });
  }

  function changeEmail() { setPendingEmail(''); action.setError(''); }

  return (
    <AuthGate next={next}>
      {pendingEmail ? (
        <AuthPage title="Check your email." detail={`Enter the code sent to ${pendingEmail}.`}>
          <CodeForm busy={action.busy} error={action.error} cooldown={cooldown.seconds} onResend={resend}
            changeLabel="Change email" onChange={changeEmail}
            onVerify={token => void action.run(auth => auth.verifyOtp({ email: pendingEmail, token, type: 'email' }))} />
        </AuthPage>
      ) : (
        <AuthPage title="Create your account." back={() => router.canGoBack() ? router.back() : signIn()}>
          <Field label="Name" autoComplete="name" autoCapitalize="words" maxLength={64} value={name} onChangeText={setName} editable={!action.busy} />
          <EmailField value={email} onChangeText={setEmail} editable={!action.busy} />
          <PasswordField fresh value={password} onChangeText={setPassword} editable={!action.busy} onSubmitEditing={submit} />
          <Caption>{password.length >= 8 && !validPassword(password) ? 'Use a shorter password.' : 'Use at least 8 characters.'}</Caption>
          {action.error ? <ErrorText>{action.error}</ErrorText> : null}
          <Button label="Create account" busy={action.busy} disabled={!ready} onPress={submit} />
          <AuthOptions busy={action.busy} onSocial={provider => void action.run(() => startSocialSignIn(provider, next))}
            onPhone={() => router.push({ pathname: '/phone-sign-in', params: { next } })} />
          <AuthLink label="Already have an account? Sign in" disabled={action.busy} onPress={signIn} />
        </AuthPage>
      )}
    </AuthGate>
  );
}
