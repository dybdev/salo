import { AltArrowLeftIcon } from '@solar-icons/react-native/linear/alt-arrow-left';
import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { useIsFocused, useRouter } from 'expo-router';
import { useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps,
  type TextProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { blocks, colors, fonts } from '@/theme';
import { PressTarget, sceneIn, stateIn, useMotionPreference } from './motion';
import { SaloMark } from './SaloMark';

export function ScreenSurface({ children, style }: { children: ReactNode; style: StyleProp<ViewStyle> }) {
  const focused = useIsFocused();
  const ref = useRef<ComponentRef<typeof SafeAreaView>>(null);

  useLayoutEffect(() => {
    if (Platform.OS === 'web' && typeof HTMLElement !== 'undefined' && ref.current instanceof HTMLElement) {
      ref.current.toggleAttribute('inert', !focused);
    }
  }, [focused]);

  return (
    <SafeAreaView ref={ref} style={style} edges={['top', 'left', 'right']}
      accessibilityElementsHidden={!focused} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}
      pointerEvents={focused ? 'auto' : 'none'}>
      {children}
    </SafeAreaView>
  );
}

export function Page({ children, footer, tab = false }: { children: ReactNode; footer?: ReactNode; tab?: boolean }) {
  const insets = useSafeAreaInsets();
  const reduced = useMotionPreference();
  return (
    <ScreenSurface style={styles.shell}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.shell}>
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: tab ? 112 + insets.bottom : footer ? 24 : 24 + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <Animated.View entering={Platform.OS === 'web' && !tab && !reduced ? sceneIn : undefined} style={styles.pageContent}>
            {children}
          </Animated.View>
        </ScrollView>
        {footer ? <View style={[styles.footer, { paddingBottom: Math.max(14, insets.bottom) }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </ScreenSurface>
  );
}

export function AppText({ style, ...props }: TextProps) {
  return <Text {...props} style={[styles.text, style]} />;
}

export function Caption({ style, ...props }: TextProps) {
  return <Text {...props} style={[styles.caption, style]} />;
}

export function Title({ style, ...props }: TextProps) {
  return <Text accessibilityRole="header" {...props} style={[styles.title, style]} />;
}

export function SectionTitle({ style, ...props }: TextProps) {
  return <Text accessibilityRole="header" {...props} style={[styles.sectionTitle, style]} />;
}

export function Money({ style, ...props }: TextProps) {
  return <Text {...props} style={[styles.money, style]} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ label, onPress, disabled, busy, secondary, glyph }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; secondary?: boolean; glyph?: ReactNode;
}) {
  return (
    <View style={!secondary && styles.buttonBase}>
      {!secondary && !disabled && !busy ? <View pointerEvents="none" style={styles.buttonShadow} /> : null}
      <PressTarget accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} surface={!secondary}
        disabled={disabled || busy} onPress={onPress} style={[styles.button, secondary && styles.secondary]}>
        <Text style={styles.buttonLabel}>{label}</Text>
        {busy ? <ActivityIndicator color={colors.ink} /> : glyph ?? <AltArrowRightIcon size={18} color={colors.ink} />}
      </PressTarget>
    </View>
  );
}

export function IconButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return <PressTarget accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={styles.iconButton}>{children}</PressTarget>;
}

export function TopBar({ label, right, back }: { label: string; right?: ReactNode; back?: () => void }) {
  const router = useRouter();
  return (
    <View style={styles.topbar}>
      <IconButton label="Back" onPress={back ?? (() => router.canGoBack() ? router.back() : router.replace('/'))}>
        <AltArrowLeftIcon size={19} color={colors.ink} />
      </IconButton>
      <Text style={styles.topbarLabel}>{label}</Text>
      {right ?? <View style={styles.iconSpace} />}
    </View>
  );
}

export function Field({ label, error, style, onFocus, onBlur, ...props }: TextInputProps & { label: string; error?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} selectionColor={colors.violet} {...props}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        style={[styles.input, style, focused && styles.focused, error && styles.invalid]} />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const reduced = useMotionPreference();
  return <Animated.Text entering={reduced ? undefined : stateIn} accessibilityRole="alert" style={styles.error}>{children}</Animated.Text>;
}

export function Loading() {
  return <View style={styles.loading}><ActivityIndicator color={colors.ink} /></View>;
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' }) {
  return <Text style={[styles.badge, tone === 'success' && styles.success, tone === 'warning' && styles.warning]}>{label}</Text>;
}

export function Wordmark() {
  return (
    <View accessible accessibilityLabel="Salo" style={styles.brand}>
      <SaloMark size={24} />
      <Text style={styles.brandText}>salo</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.paper },
  page: { paddingHorizontal: 20, paddingTop: 13, width: '100%', maxWidth: 540, alignSelf: 'center' },
  pageContent: { gap: 16 },
  footer: { width: '100%', maxWidth: 540, alignSelf: 'center', paddingTop: 10, paddingHorizontal: 20, backgroundColor: colors.paper, borderTopWidth: 1, borderColor: colors.border },
  text: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, lineHeight: 21 },
  caption: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, lineHeight: 18 },
  title: { fontFamily: fonts.display, fontSize: 46, lineHeight: 46, color: colors.ink, textTransform: 'uppercase', letterSpacing: -.6 },
  sectionTitle: { fontFamily: fonts.display, fontSize: 25, color: colors.ink, lineHeight: 28, textTransform: 'uppercase' },
  money: { fontFamily: fonts.bold, fontSize: 42, color: colors.ink, letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  card: { ...blocks.outline, backgroundColor: colors.surface, borderRadius: blocks.radius, padding: 16, gap: 8 },
  buttonBase: { marginBottom: 4, marginRight: 3 },
  buttonShadow: { position: 'absolute', top: 4, left: 3, right: -3, bottom: -4, borderRadius: blocks.radius, backgroundColor: colors.ink },
  button: { ...blocks.outline, borderRadius: blocks.radius, paddingHorizontal: 15, paddingVertical: 10, minHeight: 52, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.lime },
  buttonLabel: { flex: 1, color: colors.ink, fontFamily: fonts.bold, fontSize: 15 },
  secondary: { backgroundColor: colors.surface },
  iconButton: { ...blocks.outline, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: blocks.radius, backgroundColor: colors.surface },
  iconSpace: { width: 44 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 3 },
  topbarLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.display, color: colors.ink, fontSize: 21, textTransform: 'uppercase' },
  field: { gap: 6 },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  input: { ...blocks.outline, borderRadius: blocks.radius, minHeight: 49, color: colors.ink, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 9, fontFamily: fonts.body, fontSize: 15 },
  focused: { borderColor: colors.violet },
  invalid: { borderColor: colors.danger },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger, lineHeight: 18 },
  loading: { minHeight: 180, alignItems: 'center', justifyContent: 'center' },
  badge: { alignSelf: 'flex-start', borderRadius: 2, backgroundColor: colors.steel, overflow: 'hidden', paddingVertical: 4, paddingHorizontal: 7, fontSize: 11, fontFamily: fonts.bold, color: colors.ink },
  success: { backgroundColor: colors.limeSoft, color: colors.success },
  warning: { backgroundColor: '#F4E8D0', color: colors.warning },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { fontFamily: fonts.wordmark, fontSize: 29, color: colors.ink, letterSpacing: -1.1 },
});
