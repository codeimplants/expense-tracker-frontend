import { IconButton, Input, Text, type InputRef } from '@app/ui';
import { useState, type RefObject } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';

export function PasswordField({ label, value, onChangeText, current, inputRef, onSubmit, help }: { label: string; value: string; onChangeText: (v: string) => void; current?: boolean; inputRef?: RefObject<InputRef | null>; onSubmit?: () => void; help?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Text variant="label" aria-hidden style={{ fontFamily: 'Figtree_600SemiBold', paddingHorizontal: 4 }}>{label}</Text>
      <View>
        <Input {...(inputRef ? { ref: inputRef } : {})} aria-label={label} value={value} onChangeText={onChangeText} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete={current ? 'current-password' : 'new-password'} {...(onSubmit ? { onSubmitEditing: onSubmit } : {})} style={{ paddingRight: 56 }} />
        <View style={{ position: 'absolute', right: 6, top: 5 }}><IconButton fill="transparent" name={shown ? 'eye-off' : 'eye'} label={shown ? t('Hide the password') : t('Show the password')} onPress={() => setShown(!shown)} /></View>
      </View>
      {help ? <Text variant="small" tone="textMuted">{help}</Text> : null}
    </View>
  );
}
