import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { demoMode } from '@/lib/supabase';
import { getTrip, listTrips } from './api';

export function useTripList() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['trips', session?.user.id ?? 'demo'],
    queryFn: listTrips,
    enabled: demoMode || Boolean(session),
  });
}

export function useTrip(id?: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['trip', session?.user.id ?? 'demo', id],
    queryFn: () => getTrip(id!),
    enabled: Boolean(id && (demoMode || session)),
    refetchInterval: query => !demoMode && query.state.data?.status === 'collecting' ? 12_000 : false,
  });
}

export function useRefreshTrips() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['trips'] }),
      client.invalidateQueries({ queryKey: ['trip'] }),
    ]);
  };
}
