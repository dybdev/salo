import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { saveWallet } from './api';
import type { WalletProvider } from './types';

export async function saveWalletPhoto(input: {
  userId: string; provider: WalletProvider; name: string; hint: string; uri: string | null; existing: string | null;
}) {
  if (!supabase) throw new Error('Connect Salo to Supabase first.');
  if (!input.uri) return saveWallet(input.provider, input.name, input.hint, input.existing);

  const image = await ImageManipulator.manipulate(input.uri).renderAsync();
  const png = await image.saveAsync({ format: SaveFormat.PNG });
  const localFile = Platform.OS === 'web' ? null : new File(png.uri);
  const bytes = localFile ? await localFile.arrayBuffer() : await (await fetch(png.uri)).arrayBuffer();
  if (bytes.byteLength > 4_000_000) {
    if (localFile?.exists) localFile.delete();
    throw new Error('Pick a QR image smaller than 4 MB.');
  }
  const key = `${input.userId}/${randomUUID()}.png`;
  const bucket = supabase.storage.from('wallet-qrs');
  try {
    const { error } = await bucket.upload(key, bytes, { contentType: 'image/png', upsert: false });
    if (error) throw new Error(error.message);
    try {
      const saved = await saveWallet(input.provider, input.name, input.hint, key);
      if (input.existing && input.existing !== key) await bucket.remove([input.existing]);
      return saved;
    } catch (error) {
      await bucket.remove([key]);
      throw error;
    }
  } finally {
    if (localFile?.exists) localFile.delete();
  }
}

export async function saveQrToPhotos(url: string) {
  if (Platform.OS === 'web') {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not download this QR.');
    const blob = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = blob;
    link.download = 'salo-wallet-qr.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(blob), 5000);
    return;
  }
  const permission = await requestPermissionsAsync(true, ['photo']);
  if (!permission.granted) throw new Error('Allow photo saving in Settings and try again.');
  const cached = new File(Paths.cache, `salo-qr-${randomUUID()}.png`);
  try {
    const file = await File.downloadFileAsync(url, cached);
    await Asset.create(file.uri);
  } finally {
    if (cached.exists) cached.delete();
  }
}
