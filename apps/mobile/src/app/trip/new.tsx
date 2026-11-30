import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Caption, ErrorText, Field, Page, Title, TopBar } from '@/components/ui';
import { createTrip } from '@/features/trips/api';
import { useRefreshTrips } from '@/features/trips/queries';
import { toCentavos } from '@/lib/money';

const namesFrom = (value: string) => value.split(/[,\n]/).map(name => name.trim()).filter(Boolean);
const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};
const formSchema = z.object({
  name: z.string().trim().min(2, 'Enter the trip name.').max(80),
  booking: z.string().trim().min(2, 'Enter a booking name.').max(80),
  amount: z.string().refine(value => toCentavos(value) !== null, 'Enter a valid peso amount.'),
  due: z.string().refine(validDate, 'Use a valid date in YYYY-MM-DD format.'),
  members: z.string().refine(value => {
    const names = namesFrom(value);
    return names.length >= 1 && names.length <= 29 && names.every(name => name.length <= 80);
  }, 'Add 1 to 29 names, separated by commas.'),
}).refine(value => (toCentavos(value.amount) ?? 0) >= namesFrom(value.members).length + 1,
  { path: ['amount'], message: 'Allow at least one centavo per person.' });
type Values = z.infer<typeof formSchema>;

export default function NewTrip() {
  const router = useRouter();
  const refresh = useRefreshTrips();
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: '', booking: '', amount: '', due: '', members: '' },
  });
  const mutation = useMutation({
    mutationFn: (values: Values) => createTrip({
      name: values.name, booking: values.booking, targetCentavos: toCentavos(values.amount)!,
      dueOn: values.due, members: namesFrom(values.members),
    }),
    onSuccess: async trip => {
      await refresh();
      router.replace({ pathname: '/trip/[tripId]', params: { tripId: trip.id } });
    },
  });
  const fields = [
    { name: 'name', label: 'Trip name', placeholder: 'La Union weekend' },
    { name: 'booking', label: 'What are you booking?', placeholder: 'Villa reservation' },
    { name: 'amount', label: 'Booking amount (₱)', placeholder: '12000.00' },
    { name: 'due', label: 'Payment deadline', placeholder: 'YYYY-MM-DD' },
    { name: 'members', label: 'Friends joining', placeholder: 'Ana, Jules, Nico' },
  ] as const;

  return (
    <Page footer={<Button label="Create trip fund" busy={mutation.isPending} onPress={handleSubmit(values => mutation.mutate(values))} />}>
      <TopBar label="Trips" />
      <Title>New trip fund.</Title>
      <Caption>Enter the full amount. Salo splits it equally across you and your friends.</Caption>
      {fields.map(({ name, label, placeholder }) => (
        <Controller key={name} control={control} name={name} render={({ field, fieldState }) => (
          <Field label={label} placeholder={placeholder} value={field.value} onChangeText={field.onChange}
            onBlur={field.onBlur} error={fieldState.error?.message} keyboardType={name === 'amount' ? 'decimal-pad' : 'default'}
            multiline={name === 'members'} />
        )} />
      ))}
      {mutation.error ? <ErrorText>{mutation.error.message}</ErrorText> : null}
    </Page>
  );
}
