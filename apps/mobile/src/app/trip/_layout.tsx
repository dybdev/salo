import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { useMotionPreference } from '@/components/motion';
import { RequireSession } from '@/lib/auth';
import { colors } from '@/theme';

export default function TripLayout() {
  const reduced = useMotionPreference();
  return (
    <RequireSession>
      <Stack screenOptions={{ headerShown: false, animation: reduced ? 'none' : Platform.OS === 'android' ? 'slide_from_right' : 'default', contentStyle: { backgroundColor: colors.paper } }} />
    </RequireSession>
  );
}
