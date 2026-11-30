import { Platform } from 'react-native';

export async function scheduleTripReminder(tripId: string, dueOn: string) {
  if (Platform.OS === 'web') throw new Error('Open Salo on your phone to set a reminder.');
  const date = new Date(`${dueOn}T09:00:00+08:00`);
  if (Number.isNaN(date.valueOf()) || date <= new Date()) {
    throw new Error('This deadline has passed.');
  }
  const notifications = await import('expo-notifications');
  const channel = 'trip-deadlines';
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(channel, {
      name: 'Trip deadlines', importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  const existing = await notifications.getPermissionsAsync();
  const permission = existing.granted ? existing : await notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Enable Salo notifications in Settings and try again.');
  const identifier = `salo-deadline-${tripId}`;
  await notifications.cancelScheduledNotificationAsync(identifier);
  await notifications.scheduleNotificationAsync({
    identifier,
    content: { title: 'Salo trip reminder', body: 'Check your trip contribution today.' },
    trigger: { type: notifications.SchedulableTriggerInputTypes.DATE, date, channelId: channel },
  });
}
