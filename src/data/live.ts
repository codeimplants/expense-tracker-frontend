import { queryClient, refreshSoon } from './client';
import { apiBase, request } from './http';

let socket: WebSocket | null = null;
let wanted = false;
let wait = 1000;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Listens for "something changed" messages, then asks for the data again. */
export function startLive(): void {
  if (wanted) return;
  wanted = true;
  void connect();
}
export function stopLive(): void {
  wanted = false;
  if (timer) clearTimeout(timer);
  timer = null;
  socket?.close();
  socket = null;
}
function later(): void {
  if (!wanted || timer) return;
  // A little chance spreads the reconnects after a server restart.
  timer = setTimeout(() => {
    timer = null;
    void connect();
  }, wait * (0.75 + Math.random() / 2));
  wait = Math.min(wait * 2, 60_000);
}
async function connect(): Promise<void> {
  if (!wanted || socket) return;
  try {
    const { ticket } = await request<{ ticket: string }>('POST', '/v1/live-ticket', { body: {} });
    if (!wanted) return;
    const ws = new WebSocket(`${apiBase().replace(/^http/, 'ws')}/v1/live?ticket=${encodeURIComponent(ticket)}`);
    socket = ws;
    let first = wait === 1000;
    ws.onopen = () => {
      wait = 1000;
      // Whatever changed while the connection was down is not announced again.
      if (!first) refreshSoon();
      first = false;
    };
    ws.onmessage = (e: MessageEvent) => {
      try {
        const m = JSON.parse(String(e.data)) as { topic: string; groupId?: string };
        refreshSoon(m.groupId);
        if (m.topic === 'you') void queryClient.invalidateQueries({ queryKey: ['live-split'] });
      } catch { /* ignore anything unexpected */ }
    };
    ws.onclose = (e: { code?: number }) => {
      if (socket === ws) socket = null;
      // This session was ended somewhere else.
      if (e.code === 4401) void request('GET', '/v1/me').catch(() => {});
      later();
    };
    ws.onerror = () => ws.close();
  } catch {
    later();
  }
}
