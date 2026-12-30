import { exportFile } from '@app/data';
import { useOverlays } from '@app/ui';
import { t } from '@/i18n';
import { useAction } from './page';

/** Asks which kind of file, then saves or shares it. */
export function useExport(what: Parameters<typeof exportFile>[0]): [busy: boolean, save: () => void] {
  const { choose, toast } = useOverlays();
  const [busy, run] = useAction();
  return [busy, () => void choose({ title: t('Which kind of file?'), options: [{ key: 'xlsx', label: t('Excel (.xlsx)'), kind: 'primary' }, { key: 'csv', label: t('CSV') }] }).then((format) => {
    if (format) return run(async () => { toast(t('Saved {file}', { file: await exportFile(what, format as 'csv' | 'xlsx') })); });
  })];
}
