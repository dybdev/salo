import { useCallback, type ReactNode } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AddCircleIcon } from '@solar-icons/react-native/linear/add-circle';
import { AltArrowLeftIcon } from '@solar-icons/react-native/linear/alt-arrow-left';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { sceneIn, useMotionPreference } from '@/components/motion';
import { Button, IconButton, Loading, ScreenSurface } from '@/components/ui';
import { blocks, colors, fonts, spacing } from '@/theme';

export { Button as LedgerButton, Field as LedgerField } from '@/components/ui';

export function useLedgerBack(insideDetail: boolean, saving: boolean, back: () => void) {
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || !insideDetail) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) back();
      return true;
    });
    return () => listener.remove();
  }, [insideDetail, saving, back]));
}

type FrameProps = {
  title: string;
  page: string;
  addLabel?: string;
  onAdd?: () => void;
  backLabel?: string;
  onBack?: () => void;
  children: ReactNode;
};

export function LedgerFrame({ title, page, addLabel, onAdd, backLabel, onBack, children }: FrameProps) {
  const insets = useSafeAreaInsets();
  const reduced = useMotionPreference();
  return (
    <ScreenSurface style={ui.frame}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={ui.frame}>
        <View style={ui.toolbar}>
          <View style={ui.toolbarSlot}>
            {onBack && (
              <IconButton label={backLabel ?? 'Back'} onPress={onBack}>
                <AltArrowLeftIcon color={colors.ink} size={20} />
              </IconButton>
            )}
          </View>
          <Text style={ui.toolbarTitle}>{title}</Text>
          <View style={ui.toolbarSlot}>
            {onAdd && (
              <IconButton label={addLabel ?? 'Add'} onPress={onAdd}>
                <AddCircleIcon color={colors.ink} size={22} />
              </IconButton>
            )}
          </View>
        </View>
        <ScrollView
          key={page}
          contentContainerStyle={[ui.content, { paddingBottom: 112 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={reduced ? undefined : sceneIn}>{children}</Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenSurface>
  );
}

export function LedgerHeading({ title, description }: { title: string; description?: string }) {
  return (
    <View style={ui.heading}>
      <Text accessibilityRole="header" style={ui.title}>{title}</Text>
      {description && <Text style={ui.description}>{description}</Text>}
    </View>
  );
}

export function LedgerLoading({
  error,
  retry,
  noun,
}: {
  error: boolean;
  retry: () => void;
  noun: string;
}) {
  if (error) {
    return (
      <View style={ui.group}>
        <Text accessibilityRole="alert" style={ui.error}>Saved {noun} could not be loaded.</Text>
        <Button label="Try again" onPress={retry} secondary />
      </View>
    );
  }

  return <Loading />;
}

export const ui = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.paper },
  toolbar: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: 20,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toolbarSlot: { width: 44 },
  toolbarTitle: { flex: 1, color: colors.ink, fontFamily: fonts.display, fontSize: 21, textAlign: 'center', textTransform: 'uppercase' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: blocks.radius,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: spacing.sm,
  },
  heading: { marginBottom: spacing.lg, gap: spacing.sm },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 49, lineHeight: 49, letterSpacing: -.7, textTransform: 'uppercase' },
  description: { color: colors.muted, fontFamily: fonts.body, fontSize: 14, lineHeight: 22 },
  card: { ...blocks.outline, backgroundColor: colors.surface, borderRadius: blocks.radius, padding: spacing.lg },
  label: { color: colors.ink, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  sum: { fontFamily: fonts.bold, color: colors.ink, fontSize: 36, letterSpacing: -1.15, fontVariant: ['tabular-nums'] },
  amount: { color: colors.ink, fontFamily: fonts.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
  row: {
    minHeight: 54,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowLead: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconTile: {
    borderWidth: 1,
    borderColor: colors.ink,
    width: 43,
    height: 43,
    borderRadius: blocks.radius,
    backgroundColor: colors.steel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flexShrink: 1, color: colors.ink, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  rowDetail: { color: colors.muted, fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  section: { marginTop: spacing.lg },
  sectionHead: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderBottomWidth: 2,
    borderColor: colors.ink,
    paddingBottom: spacing.sm,
  },
  sectionTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 25, textTransform: 'uppercase' },
  group: { gap: spacing.md },
  field: { gap: spacing.xs },
  error: { color: colors.danger, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
});
