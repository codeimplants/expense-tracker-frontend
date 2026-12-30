import { Button, List } from '@app/ui';
import { useRouter } from '@app/nav';
import { t } from '@/i18n';
import { settingRow } from '@/components/settings-sheet';
import { Wall } from '@/components/wall';

export default function NotFound() {
  const router = useRouter();
  return (
    <Wall icon="search" missing title={t('We can’t find that page')} body={t('It may have moved, or the link may be old.')} languages={false}>
      <List>
        {settingRow('link', t('Opened an invite?'), t('Ask your friend for a new link'), () => router.replace('/groups'), false)}
        {settingRow('people-two', t('Looking for a group?'), t('See the groups you’re in'), () => router.replace('/groups'))}
      </List>
      <Button icon="house" label={t('Go to Home')} onPress={() => router.replace('/')} />
    </Wall>
  );
}
