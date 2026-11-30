import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button, ErrorText, Field } from '@/components/ui';
import { AuthGate, AuthPage, CodeForm, useAuthAction, useCodeCooldown } from '@/features/auth/AuthUi';
import { normalizedPhone } from '@/features/auth/inputs';

export default function PhoneSignIn() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [phone, setPhone] = useState('');
  const [pendingPhone, setPendingPhone] = useState('');
  const action = useAuthAction();
  const cooldown = useCodeCooldown();
  const number = normalizedPhone(phone);
  const signIn = () => router.replace({ pathname: '/sign-in', params: { next } });

  function send(phone: string) {
    void action.run(async auth => {
      const { error } = await auth.signInWithOtp({ phone });
      if (error?.code === 'phone_provider_disabled') throw new Error('Phone sign-in is unavailable in this environment.');
      if (error) throw error;
      setPendingPhone(phone);
      cooldown.start();
    });
  }

  return (
    <AuthGate next={next}>
      {pendingPhone ? (
        <AuthPage title="Check your texts." detail={`Enter the code sent to ${pendingPhone}.`} back={signIn}>
          <CodeForm busy={action.busy} error={action.error} cooldown={cooldown.seconds}
            onResend={() => { if (!cooldown.seconds) send(pendingPhone); }}
            onVerify={token => void action.run(auth => auth.verifyOtp({ phone: pendingPhone, token, type: 'sms' }))}
            changeLabel="Change number" onChange={() => { setPendingPhone(''); action.setError(''); }} />
        </AuthPage>
      ) : (
        <AuthPage title="Sign in with phone." detail="We’ll text you a six-digit code." back={signIn}>
          <Field label="Mobile number" placeholder="09XX XXX XXXX" keyboardType="phone-pad" autoComplete="tel" maxLength={28}
            value={phone} editable={!action.busy} onChangeText={setPhone} onSubmitEditing={() => { if (number) send(number); }} />
          {action.error ? <ErrorText>{action.error}</ErrorText> : null}
          <Button label="Text me a code" busy={action.busy} disabled={!number} onPress={() => { if (number) send(number); }} />
        </AuthPage>
      )}
    </AuthGate>
  );
}
