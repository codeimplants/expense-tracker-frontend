import type { Group } from '@app/contract';
import { receiptSource, useOnline } from '@app/data';
import { IconTile } from '@app/ui';
import { useEffect, useState } from 'react';
import { Image, type ImageSourcePropType } from 'react-native';

export const groupIcon = { home: 'house', trip: 'plane', couple: 'heart', event: 'party-popper', other: 'people' } as const;

/** The photo of a group, or its icon while there is none or it cannot be loaded. */
export function GroupPicture({ g, size = 44 }: { g: Pick<Group, 'type' | 'color' | 'hidden'> & { photoId?: string | null }; size?: number }) {
  const online = useOnline();
  const id = g.hidden ? null : g.photoId ?? null;
  const [shown, setShown] = useState<{ id: string; source: ImageSourcePropType } | null>(null);
  // A photo that was just sent moves from this device to the server, so its first address may stop working. It is asked for once more.
  const [failed, setFailed] = useState(0);
  useEffect(() => { setFailed(0); }, [id, online]);
  useEffect(() => {
    if (!id || failed > 1) return;
    let here = true;
    receiptSource(id, 'small').then((source) => { if (here) setShown({ id, source }); }, () => {});
    return () => { here = false; };
  }, [id, online, failed]);
  if (!id || shown?.id !== id) return <IconTile icon={g.hidden ? 'person' : groupIcon[g.type]} color={g.color} size={size} />;
  return <Image aria-hidden testID="group-photo" source={shown.source} onError={() => { setShown(null); setFailed((n) => n + 1); }} resizeMode="cover" style={{ width: size, height: size, borderRadius: size * 0.32 }} />;
}
