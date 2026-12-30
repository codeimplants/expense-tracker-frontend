import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { useTyping } from './bottom';

/**
 * Leaves room for the keyboard while it is open. On Android the view from React Native keeps a strip as high as the
 * navigation bar after the keyboard has closed, so it only takes part while somebody is typing.
 */
export function KeyboardRoom({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const typing = useTyping();
  return <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === 'ios' || typing} style={style}>{children}</KeyboardAvoidingView>;
}
