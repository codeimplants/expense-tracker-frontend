import { waitingChanges } from '@app/data';
import { Button, List } from '@app/ui';
import { useState } from 'react';
import { Modal, View } from 'react-native';
import { t } from '@/i18n';
import { plural } from '@/components/words';
import { fact } from '@/components/settings-sheet';
import { Wall } from '@/components/wall';

const Whole = ({ children, onClose }: { children: React.ReactNode; onClose: () => void }) => <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent><View style={{ flex: 1 }}>{children}</View></Modal>;
const none = () => {};
export interface Help {
  label: string;
  open: () => void;
}

/** This version can no longer talk to the server. */
export function UpdatePage({ message, onUpdate, help }: { message: string | null; onUpdate: () => void; help: Help[] }) {
  const waiting = waitingChanges();
  return (
    <Whole onClose={none}>
      <Wall center icon="download" languages={false} title={t('Time for an update')} body={message ?? t('This version has stopped working. Get the new one to carry on.')}>
        <List>
          {fact('shield-check', t('Your expenses are safe'), t('Nothing is lost when you update'))}
          {waiting ? fact('clock', t('{changes} waiting', { changes: plural(waiting, 'change') }), t('Sent after the update')) : null}
        </List>
        <Button icon="download" label={t('Update now')} onPress={onUpdate} />
        {help.slice(0, 1).map((h) => <Button key={h.label} kind="plain" small label={t('Get help')} onPress={h.open} />)}
      </Wall>
    </Whole>
  );
}
/** The app was stopped on purpose from Nexus, such as for maintenance. A server that does not answer never leads here. */
export function StoppedPage({ title, message, onRetry, help }: { title: string; message: string | null; onRetry: () => Promise<unknown>; help: Help[] }) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    await onRetry().catch(() => {});
    setBusy(false);
  };
  return (
    <Whole onClose={none}>
      <Wall center icon="wrench" languages={false} title={title} body={message || t('We’re working on it. Your expenses are safe.')}>
        <Button icon="refresh" label={t('Try again')} busy={busy} onPress={() => void retry()} />
        {help.slice(0, 1).map((h) => <Button key={h.label} kind="plain" small label={t('Get help')} onPress={h.open} />)}
      </Wall>
    </Whole>
  );
}
