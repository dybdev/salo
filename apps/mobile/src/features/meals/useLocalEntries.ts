import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/lib/auth';
import { demoMode } from '@/lib/supabase';

type EntryState<T> = {
  entries: T[] | null;
  error: boolean;
  saving: boolean;
};

function collection<T>(key: string, initialEntries: T[]) {
  let state: EntryState<T> = { entries: null, error: false, saving: false };
  let reading = false;
  const listeners = new Set<() => void>();

  function publish(next: EntryState<T>) {
    state = next;
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  function getSnapshot() {
    return state;
  }

  async function load() {
    if (reading || state.entries !== null) return;
    reading = true;
    publish({ ...state, error: false });
    try {
      const raw = await AsyncStorage.getItem(key);
      const entries: unknown = raw === null ? initialEntries : JSON.parse(raw);
      if (!Array.isArray(entries)) throw new Error('Invalid saved entries');
      publish({ entries, error: false, saving: false });
    } catch {
      publish({ ...state, error: true });
    } finally {
      reading = false;
    }
  }

  async function save(update: (entries: T[]) => T[]): Promise<boolean> {
    const { entries } = state;
    if (entries === null || state.saving) return false;
    publish({ entries, error: false, saving: true });
    try {
      const next = update(entries);
      await AsyncStorage.setItem(key, JSON.stringify(next));
      publish({ entries: next, error: false, saving: false });
      return true;
    } catch {
      publish({ entries, error: true, saving: false });
      return false;
    }
  }

  return { subscribe, getSnapshot, load, save };
}

export function createLocalEntries<T>(key: string, fixtures: T[]) {
  const collections = new Map<string, ReturnType<typeof collection<T>>>();

  return function useEntries() {
    const { session } = useAuth();
    const isDemo = demoMode && !session;
    const scope = session?.user.id ?? (isDemo ? 'demo' : 'signed-out');
    let store = collections.get(scope);
    if (!store) {
      store = collection(`${key}.${scope}`, isDemo ? fixtures : []);
      collections.set(scope, store);
    }

    const { subscribe, getSnapshot, load, save } = store;
    const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    useEffect(() => { void load(); }, [load]);
    return { ...snapshot, load, save };
  };
}
