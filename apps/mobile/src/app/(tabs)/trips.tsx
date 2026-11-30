import { AddCircleIcon } from '@solar-icons/react-native/linear/add-circle';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Badge, Button, Caption, ErrorText, Loading, Page, Title } from '@/components/ui';
import { TripRow } from '@/features/trips/TripViews';
import { useTripList } from '@/features/trips/queries';
import { demoMode } from '@/lib/supabase';
import { colors } from '@/theme';

export default function TripsTab() {
  const router = useRouter();
  const trips = useTripList();
  return (
    <Page tab>
      <View>{demoMode ? <Badge label="Demo" /> : null}<Title>Trips.</Title><Caption>Collect your ambag before you book.</Caption></View>
      <Button label="New trip fund" glyph={<AddCircleIcon size={21} color={colors.ink} />} onPress={() => router.push('/trip/new')} />
      {trips.isPending ? <Loading /> : trips.error ? <>
        <ErrorText>{trips.error.message}</ErrorText><Button label="Try again" secondary onPress={() => void trips.refetch()} />
      </> : trips.data?.length ? (
        <View>{trips.data.map(trip => <TripRow trip={trip} key={trip.id} onPress={() => router.push({ pathname: '/trip/[tripId]', params: { tripId: trip.id } })} />)}</View>
      ) : <Caption>Your first trip fund will appear here.</Caption>}
    </Page>
  );
}
