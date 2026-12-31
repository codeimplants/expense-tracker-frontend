import { uuidv7, type Group, type Note } from '@app/contract';
import { deleteNote, saveNote, useNotes } from '@app/data';
import { Button, Card, Empty, IconButton, useColors, ErrorText, Field, Row, Sheet, Stack, Text, timeText, useOverlays } from '@app/ui';
import { useState } from 'react';
import { useStale } from '@/components/conflict';
import { Gate, useAction, useSaveCheck } from '@/components/page';
import { canWrite, orKept } from '@/components/words';
import { t } from '@/i18n';

type Draft = { id: string; title: string; body: string; note: Note | null };
/** Notes everybody in the group can read, such as the Wi-Fi password. */
export function GroupNotes({ group: g }: { group: Group }) {
  const c = useColors();
  const notes = useNotes(g.id);
  const { confirm, toast } = useOverlays();
  const saveOver = useStale();
  const sure = useSaveCheck();
  const [busy, run] = useAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const write = canWrite(g);
  const open = (note: Note | null) => { setTried(false); setDraft({ id: note?.id ?? uuidv7(), title: note?.title ?? '', body: note?.body ?? '', note }); };
  const dirty = !!draft && (draft.title !== (draft.note?.title ?? '') || draft.body !== (draft.note?.body ?? ''));
  const close = async () => { if (!dirty || (await confirm({ title: t('Close without saving?'), body: t('What you typed here will be lost.'), confirm: t('Close'), cancel: t('Keep editing'), danger: true }))) setDraft(null); };
  const save = async () => {
    setTried(true);
    if (!draft?.title.trim()) return;
    if (draft.note && !(await sure(t('Everyone in the group sees the change.')))) return;
    void run(async () => {
      await saveOver('this note', draft.note?.version ?? null, (baseVersion) => saveNote(draft.id, { groupId: g.id, title: draft.title.trim(), body: draft.body, baseVersion }));
      setDraft(null);
      toast(orKept(t('Saved.')));
    });
  };
  const remove = async (n: Note) => { if (await confirm({ title: t('Delete “{title}”?', { title: n.title }), body: t('It’s removed for everyone in the group.'), confirm: t('Delete note'), danger: true })) await run(async () => { await deleteNote(n); setDraft(null); toast(orKept(t('Note deleted.'))); }); };
  return (
    <>
      <Gate of={notes}>
        {(list) => list.length ? (
          <Stack gap={12}>{list.map((n) => (
            <Card key={n.id}><Stack gap={8}><Row><Text variant="heading" style={{ flex: 1 }}>{n.title}</Text>{write ? <IconButton fill={c.subtle} name="edit" label={t('Edit {title}', { title: n.title })} onPress={() => open(n)} /> : null}</Row>{n.body ? <Text selectable>{n.body}</Text> : null}
              <Text variant="small" tone="textMuted">{`${n.updatedByName} · ${timeText(n.updatedAt)}`}</Text></Stack></Card>
          ))}</Stack>
        ) : <Empty icon="note" title={t('No notes yet')} body={t('Keep the Wi-Fi password, the landlord’s number or the packing list here. Everyone in the group can read and edit notes.')} />}
      </Gate>
      {write ? <Button kind="secondary" icon="plus" label={t('Write a note')} onPress={() => open(null)} /> : null}
      <Sheet open={!!draft} onClose={() => void close()} title={draft?.note ? t('Edit note') : t('New note')} footer={<Stack gap={8}><Button label={t('Save note')} busy={busy} onPress={save} />{draft?.note ? <Button kind="plain" small label={t('Delete note')} onPress={() => void remove(draft.note!)} /> : null}</Stack>}>
        <Field label={t('Title')} value={draft?.title ?? ''} onChangeText={(title) => setDraft(draft && { ...draft, title })} maxLength={120} />
        {tried && !draft?.title.trim() ? <ErrorText>{t('Enter a title.')}</ErrorText> : null}
        <Field label={t('Text')} value={draft?.body ?? ''} onChangeText={(body) => setDraft(draft && { ...draft, body })} multiline maxLength={10000} style={{ minHeight: 160, textAlignVertical: 'top' }} />
      </Sheet>
    </>
  );
}
