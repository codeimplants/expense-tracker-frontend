import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Whether the phone's keyboard is open. */
export function useTyping(): boolean {
  const [typing, setTyping] = useState(() => Platform.OS !== 'web' && Keyboard.isVisible());
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const [show, hide] = Platform.OS === 'ios' ? (['keyboardWillShow', 'keyboardWillHide'] as const) : (['keyboardDidShow', 'keyboardDidHide'] as const);
    const a = Keyboard.addListener(show, () => setTyping(true));
    const b = Keyboard.addListener(hide, () => setTyping(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return typing;
}
/** Room to leave for the phone's navigation bar. None while the keyboard is open, because it covers that bar. */
export function useBottomInset(): number {
  const { bottom } = useSafeAreaInsets();
  return useTyping() ? 0 : bottom;
}

/** How much of the page a browser's keyboard covers. Apps get this from KeyboardAvoidingView instead. */
export function useCovered(on: boolean): number {
  const [covered, setCovered] = useState(0);
  useEffect(() => {
    const view = Platform.OS === 'web' ? window.visualViewport : null;
    if (!on || !view) return;
    const measure = () => {
      const gap = Math.round(window.innerHeight - view.height - view.offsetTop);
      // Zooming in also shrinks the view, and small gaps are only the browser's own bars.
      setCovered(view.scale > 1.01 || gap < 80 ? 0 : gap);
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => { view.removeEventListener('resize', measure); view.removeEventListener('scroll', measure); setCovered(0); };
  }, [on]);
  return covered;
}
