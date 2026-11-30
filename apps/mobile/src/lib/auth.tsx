import type { Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from 'react-native';
import { colors } from '@/theme';
import { demoMode, supabase } from './supabase';

const recoveryKey = 'salo.auth.password-recovery.v1';
const AuthContext = createContext<{ session: Session | null; loading: boolean; recovering: boolean }>({
  session: null, loading: !demoMode, recovering: false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ session: null as Session | null, loading: !demoMode, recovering: false });

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let recoveryUser: string | null = null;
    let latestEvent = 0;
    const { data: { subscription } } = client.auth.onAuthStateChange(async (event, next) => {
      const eventId = ++latestEvent;
      if (event === 'INITIAL_SESSION' && next) {
        const savedUser = await AsyncStorage.getItem(recoveryKey).catch(() => null);
        if (eventId !== latestEvent) return;
        recoveryUser = savedUser;
      } else if (event === 'PASSWORD_RECOVERY' && next) {
        recoveryUser = next.user.id;
        await AsyncStorage.setItem(recoveryKey, recoveryUser).catch(() => undefined);
      } else if (event === 'USER_UPDATED' || event === 'SIGNED_OUT') {
        recoveryUser = null;
        await AsyncStorage.removeItem(recoveryKey).catch(() => undefined);
      }
      if (eventId === latestEvent) {
        setState({ session: next, loading: false, recovering: Boolean(next && next.user.id === recoveryUser) });
      }
    });
    const appState = Platform.OS !== 'web'
      ? AppState.addEventListener('change', (state) => {
        if (state === 'active') void client.auth.startAutoRefresh();
        else void client.auth.stopAutoRefresh();
      })
      : undefined;
    return () => {
      latestEvent++;
      subscription.unsubscribe();
      appState?.remove();
      if (Platform.OS !== 'web') void client.auth.stopAutoRefresh();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function RequireSession({ children }: { children: ReactNode }) {
  const { session, loading, recovering } = useAuth();
  const path = usePathname();
  if (loading) return <View style={styles.loading}><ActivityIndicator color={colors.ink} /></View>;
  if (recovering) return <Redirect href={{ pathname: '/forgot-password', params: { next: path } }} />;
  if (!demoMode && !session) {
    return path === '/' ? <Redirect href="/welcome" /> : <Redirect href={{ pathname: '/sign-in', params: { next: path } }} />;
  }
  return children;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
});
