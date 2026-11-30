import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const mode = process.env.EXPO_PUBLIC_SALO_MODE;
const connected = mode !== 'demo' && url && key;

if (connected && Platform.OS !== 'web') {
  // Supabase needs a native source of randomness and SHA-256 for PKCE.
  const crypto = globalThis.crypto ?? ({} as Crypto);
  if (typeof crypto.getRandomValues !== 'function') {
    Object.defineProperty(crypto, 'getRandomValues', { value: getRandomValues });
  }
  if (typeof crypto.subtle?.digest !== 'function') {
    const subtle = crypto.subtle ?? ({} as SubtleCrypto);
    Object.defineProperty(subtle, 'digest', {
      value: (algorithm: AlgorithmIdentifier, data: BufferSource) => {
        const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
        if (name !== 'SHA-256') return Promise.reject(new Error('Unsupported digest algorithm.'));
        return digest(CryptoDigestAlgorithm.SHA256, data);
      },
    });
    if (!crypto.subtle) Object.defineProperty(crypto, 'subtle', { value: subtle });
  }
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { configurable: true, value: crypto });
}

export const supabase = connected
  ? createClient(url, key, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' },
  })
  : null;

export const demoMode = supabase === null;
