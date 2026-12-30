import { saveProfile, useSession } from '@app/data';
import { Button, Field } from '@app/ui';
import { useState } from 'react';
import { useAction } from './page';
import { t } from '@/i18n';

/** People who sign up by phone have no name yet. The server calls them "Member 1234" until they choose one. */
export const needsName = (name: string): boolean => /^Member \d{4}$/.test(name);
export function AskName() {
  const { profile } = useSession();
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, run] = useAction();
  if (!profile) return null;
  const save = () => {
    setTried(true);
    if (name.trim()) void run(() => saveProfile({ name: name.trim(), defaultCurrency: profile.defaultCurrency, locale: profile.locale, timezone: profile.timezone, upiId: profile.upiId }));
  };
  return (
    <>
      <Field label={t('Your name')} value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words" maxLength={80} help={t('This is how other people will see you.')} error={tried && !name.trim() ? t('Enter your name.') : null} onSubmitEditing={save} />
      <Button label={t('Continue')} busy={busy} onPress={save} />
    </>
  );
}
