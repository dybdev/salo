import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { MotionProvider, useMotionPreference } from '@/components/motion';
import { Loading } from '@/components/ui';
import { AuthProvider } from '@/lib/auth';
import { colors, fonts } from '@/theme';

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } }));
  const [loaded, error] = useFonts({
    [fonts.display]: require('../../assets/BarlowCondensed-ExtraBold.ttf'),
    [fonts.wordmark]: require('../../assets/SpaceGrotesk-Bold.ttf'),
    [fonts.body]: require('../../assets/Inter-Regular.ttf'),
    [fonts.medium]: require('../../assets/Inter-Medium.ttf'),
    [fonts.bold]: require('../../assets/Inter-Bold.ttf'),
  });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="dark" />
      {!loaded && !error ? <Loading /> : (
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MotionProvider><RootStack /></MotionProvider>
          </AuthProvider>
        </QueryClientProvider>
      )}
    </GestureHandlerRootView>
  );
}

function RootStack() {
  const reduced = useMotionPreference();
  return (
    <Stack screenOptions={{ headerShown: false, animation: reduced ? 'none' : Platform.OS === 'android' ? 'slide_from_right' : 'default', contentStyle: { backgroundColor: colors.paper } }}>
      <Stack.Screen name="settle" options={{ animation: reduced ? 'none' : 'fade_from_bottom' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.paper } });
