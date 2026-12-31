import { useKhata } from '@app/data';
import { useLocalSearchParams } from '@app/nav';
import { Empty } from '@app/ui';
import { KhataForm } from '@/components/khata-form';
import { Gate, Page } from '@/components/page';
import { t } from '@/i18n';

export default function EditKhata() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const khata = useKhata(id);
  if (khata.data) return <KhataForm khata={khata.data} back={`/khata/${id}`} />;
  return <Page back="/khata" title={t('Edit khata')}><Gate of={khata}>{() => <Empty icon="khata" title={t('This khata isn’t here any more')} body={t('It may have been deleted on another device.')} />}</Gate></Page>;
}
