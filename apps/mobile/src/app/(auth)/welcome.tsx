import { BillListIcon } from '@solar-icons/react-native/linear/bill-list';
import { CaseIcon } from '@solar-icons/react-native/linear/case';
import { ChefHatIcon } from '@solar-icons/react-native/linear/chef-hat';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SaloMark } from '@/components/SaloMark';
import { AppText, Button, Caption, Page, Title, Wordmark } from '@/components/ui';
import { AuthGate, AuthLink } from '@/features/auth/AuthUi';
import { demoMode } from '@/lib/supabase';
import { blocks, colors, fonts } from '@/theme';

const uses = [
  { label: 'Trips', detail: 'Collect ambag before you book.', Icon: CaseIcon },
  { label: 'Meals', detail: 'Split the bill after kainan.', Icon: ChefHatIcon },
  { label: 'Everyday bills', detail: 'Keep track of what everyone owes.', Icon: BillListIcon },
];

export default function Welcome() {
  const router = useRouter();
  return (
    <AuthGate>
      <Page>
        <View style={styles.brand}><Wordmark /></View>
        <View style={styles.hero}>
          <View pointerEvents="none" style={styles.mark}><SaloMark size={124} /></View>
          <Title style={styles.title}>{'Split it with\nyour barkada.'}</Title>
        </View>
        <View style={styles.uses}>
          {uses.map(({ label, detail, Icon }) => (
            <View key={label} style={styles.row}>
              <View style={styles.tile}><Icon size={21} color={colors.ink} /></View>
              <View style={styles.rowCopy}><AppText style={styles.rowTitle}>{label}</AppText><Caption>{detail}</Caption></View>
            </View>
          ))}
        </View>
        <Button label="Get started" onPress={() => router.push('/sign-up')} />
        <Button label="Sign in" secondary onPress={() => router.push('/sign-in')} />
        {demoMode ? <AuthLink label="Explore the demo" onPress={() => router.replace('/')} /> : null}
      </Page>
    </AuthGate>
  );
}

const styles = StyleSheet.create({
  brand: { paddingBottom: 11, borderBottomWidth: 2, borderBottomColor: colors.ink },
  hero: { ...blocks.outline, borderRadius: blocks.radius, backgroundColor: colors.lime, padding: 17, minHeight: 166, justifyContent: 'center', overflow: 'hidden' },
  mark: { position: 'absolute', right: -17, top: 9, opacity: .13 },
  title: { fontSize: 50, lineHeight: 48, maxWidth: 345 },
  uses: { borderTopWidth: 2, borderTopColor: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  tile: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.ink, borderRadius: blocks.radius, backgroundColor: colors.steel },
  rowCopy: { flex: 1 },
  rowTitle: { fontFamily: fonts.bold },
});
