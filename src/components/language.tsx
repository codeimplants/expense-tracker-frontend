import { useDeviceSetting } from '@app/data';
import { Icon, IconTile, PickSheet, Text, useColors } from '@app/ui';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { language, LANGUAGE, LANGUAGES, t, type Language } from '@/i18n';

export const languageNames = LANGUAGES.map((l) => l.name).join(', ');
export function LanguageSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  // The list has closed by the time the page behind it is drawn again.
  const setting = useDeviceSetting<Language>(LANGUAGE, 'en');
  return <PickSheet open={open} onClose={onClose} title={t('Language')} value={setting.value} options={LANGUAGES.map((l) => ({ key: l.key, label: l.name, ...(l.key === 'en' ? {} : { detail: l.english }), left: <IconTile icon="language" size={40} /> }))} onPick={(key) => { setTimeout(() => void setting.set(key as Language), 250); }} />;
}
/** Changes the language before signing in. After that it is in the app settings. */
export function LanguageButton() {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable role="button" aria-label={t('Change language')} aria-haspopup="dialog" onPress={() => setOpen(true)} style={({ pressed }) => ({ height: 44, paddingHorizontal: 12, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: c.surface, opacity: pressed ? 0.75 : 1 })}>
        <Icon name="language" size={20} color={c.accent} /><Text variant="label" style={{ fontFamily: 'Figtree_700Bold' }}>{LANGUAGES.find((l) => l.key === language())!.short}</Text>
      </Pressable>
      <LanguageSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
