import { deleteReceipt, receiptSource, useOnline } from '@app/data';
import { Button, IconButton, Row, Text, useColors, useKept, useOverlays } from '@app/ui';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isWeb, pickPhoto } from './device';
import { useAction } from './page';
import type { PickedImage } from '@app/data';
import { t } from '@/i18n';

/** Asks where the photo comes from on phones. Browsers show their own file picker. */
export function usePhoto() {
  const { choose } = useOverlays();
  return async (): Promise<PickedImage | null> => {
    if (isWeb) return pickPhoto('library');
    const from = await choose({ title: t('Add a receipt'), options: [{ key: 'camera', label: t('Take a photo'), kind: 'primary' }, { key: 'library', label: t('Choose a saved photo') }] });
    return from ? pickPhoto(from as 'camera' | 'library') : null;
  };
}
/** The address of a receipt carries the session, so it is asked for when the photo is shown. */
function usePhotoSource(id: string, size: 'small' | 'large') {
  const [source, setSource] = useState<Awaited<ReturnType<typeof receiptSource>> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let here = true;
    setSource(null);
    setFailed(false);
    receiptSource(id, size).then((s) => { if (here) setSource(s); }, () => { if (here) setFailed(true); });
    return () => { here = false; };
  }, [id, size]);
  return { source, failed, fail: () => setFailed(true) };
}
function Large({ id }: { id: string }) {
  const { source, failed, fail } = usePhotoSource(id, 'large');
  if (failed) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#FFFFFF' }}>{t('This photo is not on this device. Connect to see it.')}</Text></View>;
  return source ? <Image source={source} onError={fail} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={t('Receipt photo')} /> : <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color="#FFFFFF" /></View>;
}
function Thumb({ id, onPress }: { id: string; onPress: () => void }) {
  const c = useColors();
  const { source, failed, fail } = usePhotoSource(id, 'small');
  return (
    <Pressable role="button" aria-label={t('Open receipt')} onPress={onPress} style={{ width: 84, height: 84, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: c.border, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      {failed ? <Text variant="small" tone="textMuted" center>{t('Not on this device')}</Text> : source ? <Image source={source} onError={fail} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
    </Pressable>
  );
}
export function Receipts({ ids, groupId, onAdd, onRemoved, adding, write }: { ids: readonly string[]; groupId: string; onAdd?: (image: PickedImage) => Promise<unknown>; onRemoved?: (id: string) => void; adding?: boolean; write: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const shown = useKept(!!open, open);
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const pick = usePhoto();
  const { confirm } = useOverlays();
  const [busy, run] = useAction();
  const remove = async () => {
    const id = open;
    setOpen(null); // a dialog cannot sit on top of the photo on every phone
    if (!id || !(await confirm({ title: t('Remove this receipt?'), body: t('The photo is deleted for everyone. The expense stays.'), confirm: t('Remove'), danger: true }))) return;
    void run(async () => { await deleteReceipt(id, groupId); onRemoved?.(id); });
  };
  return (
    <View style={{ gap: 12 }}>
      {ids.length ? <Row wrap gap={10}>{ids.map((id) => <Thumb key={id} id={id} onPress={() => setOpen(id)} />)}</Row> : null}
      {adding ? <Row><ActivityIndicator /><Text tone="textMuted">{t('Uploading the photo…')}</Text></Row> : null}
      {write && onAdd ? <View style={{ alignItems: 'flex-start' }}><Button kind="secondary" small icon="camera" label={ids.length ? t('Add another photo') : t('Add a receipt')} disabled={!online} busy={busy} onPress={() => void run(async () => { const p = await pick(); if (p) await onAdd(p); })} /></View> : null}
      {write && !online ? <Text variant="small" tone="textMuted">{t('Receipts need a connection.')}</Text> : null}
      <Modal visible={!!open} aria-label={t('Receipt')} transparent animationType="fade" onRequestClose={() => setOpen(null)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <Row style={{ justifyContent: 'space-between', paddingHorizontal: 8 }}>
            <IconButton name="close" label={t('Close receipt')} color="#FFFFFF" onPress={() => setOpen(null)} />
            {write ? <IconButton name="trash" label={t('Remove receipt')} color="#FFFFFF" onPress={() => void remove()} /> : null}
          </Row>
          {shown ? <Large id={shown} /> : null}
        </View>
      </Modal>
    </View>
  );
}
