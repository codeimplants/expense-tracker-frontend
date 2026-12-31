import type { Group } from '@app/contract';
import { setArchived } from '@app/data';
import { useOverlays } from '@app/ui';
import { t } from '@/i18n';
import { useAction, useSaveCheck } from './page';
import { orKept } from './words';

/** Asks, then puts a group in your own archive, or brings it back. Nobody else notices. */
export function useArchive(g: Group): () => void {
  const { toast } = useOverlays();
  const sure = useSaveCheck();
  const [, run] = useAction();
  const old = !!g.archivedAt;
  return () => void run(async () => {
    const yes = old
      ? await sure(t('You see it with your other groups again.'), t('Take {name} out of the archive?', { name: g.name }), t('Take it out'))
      : await sure(t('It’s hidden only for you. The others in it still see it, and nothing is deleted.'), t('Archive {name}?', { name: g.name }), t('Archive'));
    if (!yes) return;
    await setArchived(g.id, !old);
    toast({ text: orKept(old ? t('Back with your other groups.') : t('Archived. Find it at the bottom of your groups.')), icon: 'archive' });
  });
}
