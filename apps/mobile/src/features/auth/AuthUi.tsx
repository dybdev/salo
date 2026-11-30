import { EyeIcon } from '@solar-icons/react-native/linear/eye';
import { EyeClosedIcon } from '@solar-icons/react-native/linear/eye-closed';
import { Redirect, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type TextInputProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { PressTarget, sceneIn, useMotionPreference } from '@/components/motion';
import { Button, Caption, ErrorText, Field, Loading, Page, Title, TopBar, Wordmark } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { blocks, colors, fonts } from '@/theme';
import { authDestination } from './inputs';
import type { SocialProvider } from './oauth';

export function AuthGate({ next, children }: { next?: string; children: ReactNode }) {
  const { session, loading, recovering } = useAuth();
  if (loading) return <Page><Loading /></Page>;
  if (recovering) return <Redirect href={{ pathname: '/forgot-password', params: { next } }} />;
  if (session) return <Redirect href={authDestination(next) as Href} />;
  return children;
}

export function AuthPage({ title, detail, children, back }: {
  title: string; detail?: string; children: ReactNode; back?: () => void;
}) {
  const reduced = useMotionPreference();
  return (
    <Page>
      {back ? <TopBar label="Your account" back={back} /> : <Wordmark />}
      <Animated.View key={title} entering={reduced ? undefined : sceneIn} style={styles.content}>
        <View style={styles.heading}><Title>{title}</Title>{detail ? <Caption>{detail}</Caption> : null}</View>
        {children}
      </Animated.View>
    </Page>
  );
}

export function AuthLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <PressTarget accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </PressTarget>
  );
}

export function EmailField(props: TextInputProps) {
  return <Field label="Email address" placeholder="you@example.com" autoCapitalize="none" autoCorrect={false}
    keyboardType="email-address" autoComplete="email" {...props} />;
}

export function PasswordField({ fresh, ...props }: TextInputProps & { fresh?: boolean }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeClosedIcon : EyeIcon;
  return (
    <View>
      <Field label="Password" secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false}
        autoComplete={fresh ? 'new-password' : 'current-password'} style={styles.password} {...props} />
      <PressTarget accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        style={styles.passwordToggle} onPress={() => setVisible(value => !value)}>
        <Icon size={20} color={colors.ink} />
      </PressTarget>
    </View>
  );
}

export function AuthOptions({ busy, onSocial, onPhone }: {
  busy: boolean; onSocial: (provider: SocialProvider) => void; onPhone: () => void;
}) {
  const methods = [
    { label: 'Google', run: () => onSocial('google') },
    { label: 'Phone', run: onPhone },
    { label: 'Facebook', run: () => onSocial('facebook') },
  ];
  return (
    <View style={styles.options}>
      <View style={styles.divider}><View style={styles.rule} /><Caption>Or sign in with</Caption><View style={styles.rule} /></View>
      <View style={styles.providers}>
        {methods.map(({ label, run }) => (
          <PressTarget key={label} accessibilityRole="button" accessibilityLabel={`Sign in with ${label}`} disabled={busy}
            onPress={run} style={styles.provider}>
            <Text style={styles.providerLabel}>{label}</Text>
          </PressTarget>
        ))}
      </View>
    </View>
  );
}

export function CodeForm({ busy, error, cooldown, onVerify, onResend, changeLabel, onChange }: {
  busy: boolean; error: string; cooldown: number; onVerify: (code: string) => void; onResend: () => void;
  changeLabel: string; onChange: () => void;
}) {
  const [code, setCode] = useState('');
  const submit = () => { if (code.length === 6) onVerify(code); };
  return (
    <>
      <Field label="Six-digit code" value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} onSubmitEditing={submit} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label="Verify code" busy={busy} disabled={code.length !== 6} onPress={submit} />
      <View style={styles.codeActions}>
        <AuthLink label={cooldown ? `Resend in ${cooldown}s` : 'Resend code'} disabled={busy || cooldown > 0} onPress={onResend} />
        <AuthLink label={changeLabel} disabled={busy} onPress={onChange} />
      </View>
    </>
  );
}

export function useCodeCooldown() {
  const [expiresAt, setExpiresAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return { seconds, start: () => { setSeconds(60); setExpiresAt(Date.now() + 60_000); } };
}

export function useAuthAction() {
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: (auth: NonNullable<typeof supabase>['auth']) => Promise<unknown>) {
    if (active.current) return;
    if (!supabase) { setError('Sign-in and account creation need a connected Salo build.'); return; }
    active.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await action(supabase.auth);
      if (result && typeof result === 'object' && 'error' in result && result.error) throw result.error;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return { busy, error, setError, run };
}

const styles = StyleSheet.create({
  content: { gap: 15 },
  heading: { gap: 7, marginTop: 12, marginBottom: 5 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontFamily: fonts.bold, fontSize: 14, color: colors.violet },
  password: { paddingRight: 50 },
  passwordToggle: { position: 'absolute', right: 2, bottom: 2, width: 44, height: 45, justifyContent: 'center', alignItems: 'center' },
  options: { gap: 12 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { height: 1, flex: 1, backgroundColor: colors.border },
  providers: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  provider: { ...blocks.outline, flexGrow: 1, minWidth: 86, minHeight: 46, borderRadius: blocks.radius, backgroundColor: colors.surface, paddingHorizontal: 9, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  providerLabel: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink, textAlign: 'center' },
  codeActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
});
