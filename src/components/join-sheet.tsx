import { zJoinCode } from '@app/contract';
import { Button, Field, Sheet } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { t } from '@/i18n';

/** For people who got a group's ID or a link from somebody, and want to open it in the app. */
export function JoinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    const token = /(?:join\/)?([A-Za-z0-9_-]{20,100})\/?\s*$/.exec(text.trim())?.[1];
    const code = token ? null : zJoinCode.safeParse(text.trim().split('/').at(-1));
    if (!token && !code?.success) return setError(t('Type the 8 letters and numbers of the group ID, or paste the whole link.'));
    setText('');
    setError(null);
    onClose();
    router.push(token ? `/join/${token}` : `/ask/${code!.data}`);
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('Join a group')} footer={<Button label={t('Continue')} onPress={go} />}>
      <Field label={t('Group ID or invite link')} value={text} onChangeText={(v) => { setText(v); setError(null); }} error={error} autoCapitalize="characters" autoCorrect={false} onSubmitEditing={go} help={t('An ID looks like ABCD-2345. Anyone in the group can find it under Members.')} />
    </Sheet>
  );
}
