import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { t } from '@/i18n';
import { Icon } from './icons';
import { useColors } from './theme';

const ENOUGH = 64;
/** Pulling a page down from its top refreshes it, as in the phone apps. Browsers have no such thing for a list inside a page. */
export function Pull({ refresh, children }: { refresh?: { busy: boolean; run: () => void } | undefined; children: ReactNode }) {
  const c = useColors();
  const box = useRef<View>(null);
  const [y, setY] = useState(0);
  const latest = useRef(refresh);
  useEffect(() => { latest.current = refresh; });
  const on = !!refresh;
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!on || !el) return;
    let from: { x: number; y: number } | null = null;
    let pulled = 0;
    let pulling = false;
    const start = (e: TouchEvent) => {
      const p = e.touches[0];
      from = null;
      if (e.touches.length !== 1 || !p || latest.current?.busy) return;
      for (let n = e.target as HTMLElement | null; n && n !== el; n = n.parentElement) if (n.scrollTop > 0) return;
      from = { x: p.clientX, y: p.clientY };
    };
    const move = (e: TouchEvent) => {
      const p = e.touches[0];
      if (!from || !p) return;
      const [dx, dy] = [p.clientX - from.x, p.clientY - from.y];
      if (!pulling) {
        if (dy < -4 || Math.abs(dx) > Math.max(8, dy)) { from = null; return; }
        if (dy < 8) return;
        pulling = true;
      }
      if (e.cancelable) e.preventDefault();
      pulled = Math.max(0, Math.min(96, dy * 0.5));
      setY(pulled);
    };
    const end = () => {
      if (pulling && pulled >= ENOUGH) latest.current?.run();
      from = null;
      pulling = false;
      pulled = 0;
      setY(0);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [on]);
  const busy = !!refresh?.busy;
  const at = busy ? ENOUGH : y;
  return (
    <View ref={box} style={{ flex: 1 }}>
      {children}
      {at ? (
        <View pointerEvents="none" {...(busy ? { role: 'status', 'aria-label': t('Refreshing') } : { 'aria-hidden': true })} style={{ position: 'absolute', top: at - 48, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
            {busy ? <ActivityIndicator size="small" color={c.accent} /> : <View style={{ opacity: at >= ENOUGH ? 1 : 0.45, transform: [{ rotate: `${at * 4}deg` }] }}><Icon name="refresh" size={19} color={c.accent} /></View>}
          </View>
        </View>
      ) : null}
    </View>
  );
}
