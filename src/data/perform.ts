import { queue } from './client';
import { ApiFailure } from './http';
import type { Op } from './ops';

type Asked = Pick<Op, 'kind' | 'id'> & Partial<Omit<Op, 'kind' | 'id' | 'body'>> & { body?: object };
let kept = false;
/** Whether the last change stayed on this device, for the message after saving. Asking clears it. */
export function wasKept(): boolean {
  const was = kept;
  kept = false;
  return was;
}
/**
 * Makes a change that is not an expense. With a connection it is saved at once, and a refusal is thrown for the form to
 * show. Without one it waits on this device, already shows everywhere, and is sent later.
 */
export async function perform(asked: Asked): Promise<{ waiting: boolean; answer: unknown }> {
  const op: Op = { act: 'save', groupId: null, version: null, isNew: false, makes: [], name: '', ...asked, body: JSON.parse(JSON.stringify(asked.body ?? {})) as Record<string, unknown> };
  const groupId = op.kind === 'group' ? op.id : op.groupId;
  kept = false;
  const o = await queue.add({ type: 'op', op, expenseIds: [], groupIds: groupId ? [groupId] : [] });
  if (o.state === 'failed') {
    await queue.discard(o.changeId);
    throw new ApiFailure(409, o.error?.code ?? 'error', o.error?.message ?? 'Something went wrong. Try again.', { current: o.current });
  }
  kept = o.state === 'waiting';
  return { waiting: kept, answer: o.answer };
}
