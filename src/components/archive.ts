import type { Group } from '@app/contract';
import { groupInput, saveGroup } from '@app/data';
import { useOverlays } from '@app/ui';
import { t } from '@/i18n';
import { useStale } from './conflict';
import { useAction, useSaveCheck } from './page';
import { orKept } from './words';

/** Asks, then hides a group for everyone in it, or brings it back. */
export function useArchive(g: Group): () => void {
  const { toast } = useOverlays();
  const sure = useSaveCheck();
  const saveOver = useStale();
  const [, run] = useAction();
  const old = !!g.archivedAt;
  return () => void run(async () => {
    const yes = old
      ? await sure(t('Everyone sees it with their other groups again.'), t('Take {name} out of the archive?', { name: g.name }), t('Take it out'))
      : await sure(t('It’s hidden for everyone in it. Nothing is deleted.'), t('Archive {name}?', { name: g.name }), t('Archive'));
    if (!yes) return;
    if ((await saveOver('this group', g.version, (baseVersion) => saveGroup(g.id, groupInput(g, { archived: !old, baseVersion: baseVersion! })))) === 'saved') toast({ text: orKept(old ? t('Back with your other groups.') : t('Archived. Find it at the bottom of your groups.')), icon: 'archive' });
  });
}
