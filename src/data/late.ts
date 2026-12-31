import { isQuiet } from './ops';
import type { QueuedChange } from './queue';

/** How long a save may take before anything is said about it. */
export const QUIET = 3000;
/** The changes worth a message at this moment. A save that is simply on its way is not one of them. */
export const lateChanges = (all: readonly QueuedChange[], online: boolean, now: number): readonly QueuedChange[] => all.filter((c) => !isQuiet(c) && ((!online && c.status === 'waiting') || now - Date.parse(c.createdAt) >= QUIET));
