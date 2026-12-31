import { LIMITS } from '@app/contract';
import type { PickedImage } from '@app/data';
import { t } from '@/i18n';

export const isWeb = true;

const pick = (accept: string) => new Promise<File | null>((resolve) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => resolve(input.files?.[0] ?? null);
  input.oncancel = () => resolve(null);
  input.click();
});
/** Photos are made smaller before they are sent, which also turns other formats into JPEG. */
async function smaller(file: File, side: number): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!picture) return file;
  const scale = Math.min(1, side / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#FFFFFF';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const jpeg = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
  return jpeg && (jpeg.size < file.size || !/^image\/(jpeg|png|webp)$/.test(file.type)) ? jpeg : file;
}
export async function pickPhoto(_from: 'camera' | 'library', side = 2200): Promise<PickedImage | null> {
  const file = await pick('image/*');
  if (!file) return null;
  const image = await smaller(file, side);
  if (image.size > LIMITS.attachmentBytes) throw new Error(t('That photo is larger than 8 MB. Choose a smaller one.'));
  return { uri: URL.createObjectURL(image), mime: image.type || 'image/jpeg' };
}
export async function pickTableFile(): Promise<{ name: string; bytes: Uint8Array } | null> {
  const file = await pick('.csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  if (!file) return null;
  if (file.size > LIMITS.attachmentBytes) throw new Error(t('That file is too large.'));
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}
export async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Pages without https have no clipboard, so the browser's older way is used.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}
/** Opens the share sheet. Browsers without one copy the text instead, and the result says which happened. */
export async function share(text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if ('share' in navigator) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
    }
  }
  await copy(text);
  return 'copied';
}
