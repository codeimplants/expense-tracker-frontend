import { expect, it } from 'vitest';
import { lateChanges, QUIET } from '../src/data/late';
import type { QueuedChange } from '../src/data/queue';

const now = Date.parse('2026-12-30T10:00:00Z');
const change = (age: number, status: QueuedChange['status'] = 'waiting') => ({ id: `${age}${status}`, status, createdAt: new Date(now - age).toISOString() }) as QueuedChange;

it('says nothing about a save that is on its way', () => expect(lateChanges([change(0), change(QUIET - 1)], true, now)).toEqual([]));
it('says nothing yet about a save that just failed, since the page shows that itself', () => expect(lateChanges([change(500, 'failed')], true, now)).toEqual([]));
it('speaks up when a save takes long or stays failed', () => expect(lateChanges([change(QUIET), change(9000, 'failed')], true, now)).toHaveLength(2));
it('says at once that a change waits while offline', () => expect(lateChanges([change(0)], false, now)).toHaveLength(1));
