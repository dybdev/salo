import { Slot } from 'expo-router';
import { RequireSession } from '@/lib/auth';

export default function SettleLayout() {
  return <RequireSession><Slot /></RequireSession>;
}
