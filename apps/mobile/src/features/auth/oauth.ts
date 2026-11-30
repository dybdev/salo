import AsyncStorage from '@react-native-async-storage/async-storage';
import { createURL } from 'expo-linking';
import { openAuthSessionAsync } from 'expo-web-browser';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { authDestination, readOAuthCode } from './inputs';

export type SocialProvider = 'google' | 'facebook';

const nextKey = 'salo.auth.oauth-next.v1';
let exchange: { code: string; request: Promise<string> } | undefined;

export async function pendingSocialDestination() {
  return authDestination((await AsyncStorage.getItem(nextKey).catch(() => null)) ?? undefined);
}

export async function completeSocialSignIn(code: string) {
  if (!supabase) throw new Error('Social sign-in needs a connected Salo build.');
  const auth = supabase.auth;
  if (exchange?.code === code) return exchange.request;

  const request = (async () => {
    const next = await pendingSocialDestination();
    const { error } = await auth.exchangeCodeForSession(code);
    if (error) throw error;
    await AsyncStorage.removeItem(nextKey).catch(() => undefined);
    return next;
  })();
  exchange = { code, request };
  try {
    return await request;
  } catch (error) {
    if (exchange?.code === code) exchange = undefined;
    throw error;
  }
}

export async function startSocialSignIn(provider: SocialProvider, next?: string) {
  if (!supabase) throw new Error('Social sign-in needs a connected Salo build.');
  const callback = createURL('auth/callback');
  if (/^exps?:/.test(callback)) throw new Error('Open a Salo development or staging build for social sign-in.');

  const settings = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '')}/auth/v1/settings`, {
    headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
  });
  if (!settings.ok) throw new Error('Couldn’t check sign-in options. Try again.');
  if (!(await settings.json()).external?.[provider]) {
    throw new Error(`${provider === 'google' ? 'Google' : 'Facebook'} sign-in is unavailable in this environment.`);
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callback, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw error ?? new Error('Couldn’t start sign-in.');
  await AsyncStorage.setItem(nextKey, authDestination(next));
  if (Platform.OS === 'web') {
    window.location.assign(data.url);
    return;
  }
  const result = await openAuthSessionAsync(data.url, callback);
  if (result.type !== 'success') {
    await AsyncStorage.removeItem(nextKey).catch(() => undefined);
    return;
  }
  const code = readOAuthCode(result.url, callback);
  if (!code) throw new Error('Sign-in couldn’t be completed. Try again.');
  return completeSocialSignIn(code);
}
