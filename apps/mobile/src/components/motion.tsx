import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const MotionPreference = createContext(false);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const sceneIn = FadeInDown.duration(200).easing(Easing.bezier(0.22, 0.8, 0.24, 1)).withInitialValues({
  opacity: 0.72,
  transform: [{ translateY: 8 }],
}).reduceMotion(ReduceMotion.System);

export const stateIn = FadeIn.duration(160).reduceMotion(ReduceMotion.System);

export function MotionProvider({ children }: { children: ReactNode }) {
  const initialPreference = useReducedMotion();
  const [reduced, setReduced] = useState(initialPreference);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      const update = () => setReduced(query.matches);
      update();
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => subscription.remove();
  }, []);

  return <MotionPreference.Provider value={reduced}>{children}</MotionPreference.Provider>;
}

export function useMotionPreference() {
  return useContext(MotionPreference);
}

export function PressTarget({ style, surface = false, onPressIn, onPressOut, accessibilityState, disabled, ...props }:
  Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; surface?: boolean }) {
  const reduced = useMotionPreference();
  const down = useSharedValue(0);
  const webState = Platform.OS === 'web' ? {
    'aria-selected': accessibilityState?.selected,
    'aria-expanded': accessibilityState?.expanded,
    'aria-busy': accessibilityState?.busy,
  } : undefined;
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: disabled ? 0.52 : 1 - down.value * 0.15,
    transform: [
      { translateX: surface && !reduced ? down.value * 2 : 0 },
      { translateY: surface && !reduced ? down.value * 3 : 0 },
      { scale: reduced || surface ? 1 : 1 - down.value * 0.025 },
    ],
  }));

  useEffect(() => {
    if (disabled) down.value = 0;
  }, [disabled, down]);

  return (
    <AnimatedPressable
      accessibilityState={accessibilityState}
      {...webState}
      {...props}
      disabled={disabled}
      style={[style, animatedStyle]}
      onPressIn={(event) => {
        down.value = withTiming(1, { duration: reduced ? 0 : 90, reduceMotion: ReduceMotion.System });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        down.value = withTiming(0, { duration: reduced ? 0 : 155, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
        onPressOut?.(event);
      }}
    />
  );
}
