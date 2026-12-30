import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { reportCrash, watchCrashes } from './core';
import { t } from '@/i18n';

const Screen = lazy(() => import('./crash-screen'));

/** The last resort. It uses nothing of the app itself, since that is what failed. */
function Plain({ onReset }: { onReset: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#F6F1FA' }}>
      <Text role="heading" style={{ fontSize: 18, fontWeight: '600', color: '#2E1F3D' }}>{t('Something went wrong')}</Text>
      <Text style={{ fontSize: 14.4, color: '#5C4D67', textAlign: 'center' }}>{t('Your saved changes are safe.')}</Text>
      <Pressable role="button" onPress={onReset} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: '#7A2E77' }}><Text style={{ color: '#FFFFFF', fontSize: 14.4, fontWeight: '600' }}>{t('Try again')}</Text></Pressable>
    </View>
  );
}
interface State { error: Error | null; again: number }
class Boundary extends Component<{ fallback: (error: Error, reset: () => void) => ReactNode; where: string; children: ReactNode }, State> {
  override state: State = { error: null, again: 0 };
  static getDerivedStateFromError(error: Error): Partial<State> { return { error }; }
  override componentDidCatch(error: Error, info: ErrorInfo) { reportCrash(error, this.props.where, info.componentStack ?? undefined); }
  reset = () => this.setState((s) => ({ error: null, again: s.again + 1 }));
  override render() {
    return this.state.error ? this.props.fallback(this.state.error, this.reset) : this.props.children;
  }
}
export function CrashGuard({ children }: { children: ReactNode }) {
  watchCrashes();
  return (
    <Boundary where="app" fallback={(error, reset) => (
      <Boundary where="crash-screen" fallback={() => <Plain onReset={reset} />}>
        <Suspense fallback={<Plain onReset={reset} />}><Screen error={error} onReset={reset} /></Suspense>
      </Boundary>
    )}>{children}</Boundary>
  );
}
