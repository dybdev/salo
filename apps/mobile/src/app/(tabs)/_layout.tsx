import { BillListIcon } from '@solar-icons/react-native/linear/bill-list';
import { CaseIcon } from '@solar-icons/react-native/linear/case';
import { ChefHatIcon } from '@solar-icons/react-native/linear/chef-hat';
import { Home2Icon } from '@solar-icons/react-native/linear/home-2';
import { BillListIcon as BillBold } from '@solar-icons/react-native/bold/bill-list';
import { CaseIcon as CaseBold } from '@solar-icons/react-native/bold/case';
import { ChefHatIcon as ChefBold } from '@solar-icons/react-native/bold/chef-hat';
import { Home2Icon as HomeBold } from '@solar-icons/react-native/bold/home-2';
import * as Haptics from 'expo-haptics';
import { Tabs, useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressTarget, useMotionPreference } from '@/components/motion';
import { RequireSession } from '@/lib/auth';
import { colors, fonts } from '@/theme';

const destinations = {
  index: { name: 'Home', href: '/', active: HomeBold, icon: Home2Icon },
  trips: { name: 'Trips', href: '/trips', active: CaseBold, icon: CaseIcon },
  meals: { name: 'Meals', href: '/meals', active: ChefBold, icon: ChefHatIcon },
  bills: { name: 'Bills', href: '/bills', active: BillBold, icon: BillListIcon },
} as const;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const dockGap = 4;

function FloatingDock({ state }: TabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [width, setWidth] = useState(0);
  const reduced = useMotionPreference();
  const tabIndex = useSharedValue(state.index);
  const tabWidth = Math.max((width - dockGap * (state.routes.length - 1)) / state.routes.length, 0);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: tabIndex.value * (tabWidth + dockGap) }] }));

  useEffect(() => {
    tabIndex.value = reduced ? state.index : withSpring(state.index, {
      damping: 26, stiffness: 350, mass: 0.8, overshootClamping: true, reduceMotion: ReduceMotion.System,
    });
  }, [reduced, state.index, tabIndex]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboardOpen) return null;
  return (
    <View pointerEvents="box-none" style={[styles.position, { bottom: insets.bottom + 12 }]}>
      <View style={styles.dock} accessibilityRole="tablist">
        <View style={styles.dockRow} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          {tabWidth > 0 ? <Animated.View pointerEvents="none" style={[styles.indicator, { width: tabWidth }, slide]} /> : null}
          {state.routes.map((route, index) => {
            const item = destinations[route.name as keyof typeof destinations];
            if (!item) return null;
            const selected = state.index === index;
            const Icon = selected ? item.active : item.icon;
            const foreground = selected ? colors.lime : colors.surface;
            return (
              <PressTarget key={route.key} accessibilityRole="tab" accessibilityLabel={item.name}
                accessibilityState={{ selected }} style={styles.tab}
                onPress={() => {
                  if (!selected) {
                    void Haptics.selectionAsync().catch(() => undefined);
                    router.navigate(item.href);
                  }
                }}>
                <Icon size={22} color={foreground} />
                <Text style={[styles.label, { color: foreground }, selected && styles.selectedLabel]}>{item.name}</Text>
              </PressTarget>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabLayout() {
  const reduced = useMotionPreference();
  return (
    <RequireSession>
      <Tabs tabBar={(props) => <FloatingDock {...props} />} screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'fade', sceneStyle: { backgroundColor: colors.paper } }}>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="trips" options={{ title: 'Trips' }} />
        <Tabs.Screen name="meals" options={{ title: 'Meals' }} />
        <Tabs.Screen name="bills" options={{ title: 'Bills' }} />
      </Tabs>
    </RequireSession>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  dock: { maxWidth: 440, width: '100%', padding: 5, backgroundColor: colors.ink, borderRadius: 6, boxShadow: '0 4px 14px #14141438' },
  dockRow: { flexDirection: 'row', gap: dockGap },
  indicator: { position: 'absolute', left: 0, bottom: 0, height: 2, backgroundColor: colors.lime },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 2, paddingTop: 4, paddingBottom: 7 },
  label: { fontSize: 11, fontFamily: fonts.medium },
  selectedLabel: { fontFamily: fonts.bold },
});
