import Clipboard from '@react-native-clipboard/clipboard';
import { APP_NAME, LIMITS } from '@app/contract';
import type { PickedImage } from '@app/data';
import { PermissionsAndroid, Platform, Share } from 'react-native';
import { t } from '@/i18n';

export const isWeb = Platform.OS === 'web';
const TOO_LARGE = 'That photo is larger than 8 MB. Choose a smaller one.';

export async function pickPhoto(from: 'camera' | 'library', side = 2200): Promise<PickedImage | null> {
  // Loaded only when somebody adds a photo.
  const { launchCamera, launchImageLibrary } = await import('react-native-image-picker');
  const denied = new Error(t('{APP_NAME} can’t use the camera. Allow it in your phone’s settings, or choose a saved photo.', { APP_NAME }));
  if (from === 'camera' && Platform.OS === 'android' && (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)) !== PermissionsAndroid.RESULTS.GRANTED) throw denied;
  // Making it smaller also turns the phone's own photo format into JPEG.
  const options = { mediaType: 'photo', quality: 0.7, maxWidth: side, maxHeight: side, conversionQuality: 0.7, assetRepresentationMode: 'compatible' } as const;
  const r = await (from === 'camera' ? launchCamera({ ...options, saveToPhotos: false }) : launchImageLibrary({ ...options, selectionLimit: 1 }));
  if (r.errorCode === 'permission') throw denied;
  if (r.errorCode) throw new Error(from === 'camera' ? t('The camera did not open. Choose a saved photo instead.') : t('Your photos did not open. Try again.'));
  const a = r.didCancel ? null : r.assets?.[0];
  if (!a?.uri) return null;
  if (a.fileSize && a.fileSize > LIMITS.attachmentBytes) throw new Error(t(TOO_LARGE));
  return { uri: a.uri, mime: a.type ?? 'image/jpeg' };
}
/** A file somebody chooses, or null when they back out. */
export async function pickTableFile(): Promise<{ name: string; bytes: Uint8Array } | null> {
  const [{ pick, isErrorWithCode, errorCodes }, { default: fs }] = await Promise.all([import('@react-native-documents/picker'), import('react-native-fs')]);
  try {
    const [f] = await pick({ allowMultiSelection: false });
    if (f.size && f.size > LIMITS.attachmentBytes) throw new Error(t('That file is too large.'));
    return { name: f.name ?? 'file', bytes: Uint8Array.from(atob(await fs.readFile(f.uri, 'base64')), (c) => c.charCodeAt(0)) };
  } catch (e) {
    if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return null;
    throw e;
  }
}
export const copy = async (text: string): Promise<void> => Clipboard.setString(text);
/** Opens the share sheet, and says whether something was shared. */
export async function share(text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  try {
    const r = await Share.share({ message: text });
    return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch {
    await copy(text);
    return 'copied';
  }
}
