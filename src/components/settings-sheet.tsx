import { mayLoseAccount, signOut, useDeviceSetting, useWaiting, useSession, waitingChanges } from '@app/data';
import { Store, useStore } from '@app/data/store';
import { useRouter, type Href } from '@app/nav';
import { checkForUpdate, useHelp } from '@app/sdk';
import { Button, Icon, IconTile, List, ListRow, palettes, radii, Row, Segments, Sheet, Text, THEMES, useOverlays, useTheme, type IconName, type ThemeChoice, type ThemeName } from '@app/ui';
import { Pressable, View } from 'react-native';
import { t } from '@/i18n';
import { lockNow, useLockSetting } from './app-lock';
import { isWeb } from './device';
import { LanguageSheet, languageNames } from './language';
import { useAction } from './page';
import { usePushSetting } from './push-news';
import { plural } from './words';

const open = new Store(false);
const choosing = new Store(false);
/** App settings can be opened from any page: the gear of the main tabs, a group's menu and the side menu. */
export const openSettings = () => open.set(true);

const COLOR_NAMES = (): Record<ThemeName, string> => ({ sunset: t('Sunset'), ocean: t('Ocean'), violet: t('Violet'), midnight: t('Midnight'), graphite: t('Graphite') });
/** Each circle shows its own two colours, whichever one is in use now. */
function ColorPicker() {
  const { colors: c, dark } = useTheme();
  const color = useDeviceSetting<ThemeName>('color', 'sunset');
  const names = COLOR_NAMES();
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radii.l, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 10, borderWidth: 1, borderColor: c.edge }}>
      <Text variant="strong">{t('Colour')}</Text>
      <View role="radiogroup" aria-label={t('Colour')} style={{ flexDirection: 'row' }}>
        {THEMES.map((name) => {
          const on = name === (THEMES.includes(color.value) ? color.value : 'sunset');
          const its = palettes[name][dark ? 'dark' : 'light'];
          return (
            <Pressable key={name} role="radio" aria-checked={on} aria-label={names[name]} onPress={() => void color.set(name)} style={({ pressed }) => ({ flex: 1, minHeight: 78, alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 50, height: 50, borderRadius: 25, borderWidth: 2.5, borderColor: on ? c.accent : 'transparent', padding: 3 }}>
                <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ flex: 1, alignSelf: 'stretch', backgroundColor: its.brand }} /><View style={{ flex: 1, alignSelf: 'stretch', backgroundColor: its.fade[dark ? 0 : 1] }} />
                  {on ? <View style={{ position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color={c.accent} /></View> : null}
                </View>
              </View>
              <Text variant="label" tone={on ? 'text' : 'textMuted'}>{names[name]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
export function ThemePicker() {
  const theme = useDeviceSetting<ThemeChoice>('theme', 'system');
  return (
    <>
      <Segments<ThemeChoice> label={t('Theme')} value={theme.value} onChange={(v) => void theme.set(v)} options={[{ key: 'light', label: t('Light'), icon: 'sun' }, { key: 'dark', label: t('Dark'), icon: 'moon' }, { key: 'system', label: t('Auto'), icon: isWeb ? 'computer' : 'phone' }]} />
      <ColorPicker />
    </>
  );
}
export const settingRow = (icon: IconName, title: string, detail: string, onPress: () => void, chevron = true) => <ListRow key={title} left={<IconTile icon={icon} size={42} />} title={title} {...(detail ? { subtitle: detail } : {})} chevron={chevron} onPress={onPress} />;
/** Says something, without leading anywhere. */
export const fact = (icon: IconName, title: string, detail: string) => <ListRow key={title} left={<IconTile icon={icon} size={42} />} title={title} subtitle={detail} />;
export function useLeave() {
  const { confirm, toast } = useOverlays();
  const router = useRouter();
  const [busy, run] = useAction();
  return {
    busy,
    leave: async () => {
      const waiting = waitingChanges();
      // Without another way in, the account would be out of reach: email sign-in is gone.
      if (mayLoseAccount() && !(await confirm({ title: t('Add your phone number first?'), body: t('This account has no phone number or Google sign-in yet, so you may not be able to get back in.'), confirm: t('Sign out anyway'), cancel: t('Add phone number'), danger: true }))) return router.push('/security');
      const sure = await confirm({
        title: t('Sign out?'), body: waiting ? t('{changes} on this device have not reached the server and will be lost.', { changes: plural(waiting, 'change') }) : t('Saved data is removed from this device. Your account and groups stay as they are.'),
        confirm: waiting ? t('Sign out and lose them') : t('Sign out'), danger: waiting > 0,
      });
      if (sure) await run(signOut);
    },
    remove: () => (waitingChanges() ? toast({ text: t('Sync or discard your waiting changes first.'), icon: 'alert' }) : router.push('/delete-account')),
  };
}
export const savedWords = (waiting: number) => (waiting ? t('{changes} waiting to sync', { changes: plural(waiting, 'change') }) : t('Everything is saved'));

export function SettingsSheet() {
  const on = useStore(open);
  const router = useRouter();
  const { toast } = useOverlays();
  const { profile } = useSession();
  const waiting = useWaiting().length;
  const lock = useLockSetting();
  const news = usePushSetting();
  const languages = useStore(choosing);
  const help = useHelp(profile?.userId ?? null);
  const { busy, leave, remove } = useLeave();
  const [, run] = useAction();
  const close = () => open.set(false);
  // The next page opens once the sheet has gone, so the two never fight over the screen.
  const go = (href: Href) => () => { close(); setTimeout(() => router.push(href), isWeb ? 0 : 250); };
  const then = (work: () => void) => () => { close(); setTimeout(work, 300); };
  if (!profile) return null;
  return (
    <>
      <Sheet open={on} onClose={close} title={t('App settings')}>
        <ThemePicker />
        <List>
          {settingRow('person', t('Your profile'), profile.name, go('/profile'))}
          {settingRow('language', t('Language'), languageNames, then(() => choosing.set(true)))}
          {settingRow('filter', t('All settings'), t('Currency, sign-in and more'), go('/account'))}
        </List>
        <List>
          {settingRow('refresh', t('Saved on this device'), savedWords(waiting), go('/sync'))}
          {news.shown ? settingRow('bell', t('Notifications on this phone'), news.on ? t('On. New expenses, payments and reminders') : news.blocked ? t('Blocked in your phone’s settings') : t('Off. Tap to turn them on'), then(news.toggle)) : null}
          {settingRow('fingerprint', t('App lock'), lock.on ? t('On. Tap to turn it off') : t('Off. Use your fingerprint, face or PIN'), then(() => lock.change(!lock.on)))}
          {lock.on ? settingRow('lock', t('Lock the app now'), '', then(lockNow)) : null}
        </List>
        <List>
          {help.length ? settingRow('help', t('Help and support'), '', go('/account')) : null}
          {isWeb ? null : settingRow('download', t('Check for updates'), '', () => void run(async () => toast((await checkForUpdate()) ? t('A new version is ready.') : t('You have the newest version.'))))}
        </List>
        <Row gap={10}>
          <Button kind="secondary" label={t('Sign out')} busy={busy} onPress={then(() => void leave())} style={{ flex: 1 }} />
          <Button kind="danger" label={t('Delete account')} onPress={then(remove)} style={{ flex: 1 }} />
        </Row>
      </Sheet>
      <LanguageSheet open={languages} onClose={() => choosing.set(false)} />
    </>
  );
}
