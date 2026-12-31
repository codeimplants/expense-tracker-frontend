/** The page a notification is about, the same in the list and on the phone's own screen. */
export function newsTarget(n: { entityType?: string | null | undefined; entityId?: string | null | undefined; groupId?: string | null | undefined }): string | null {
  if (n.entityType === 'expense' && n.entityId) return `/expense/${n.entityId}`;
  if (n.entityType === 'khata' && n.entityId) return `/khata/${n.entityId}`;
  if (!n.groupId) return null;
  return n.entityType === 'join_request' ? `/group/${n.groupId}/members` : n.entityType === 'recurring' ? `/group/${n.groupId}/recurring` : `/group/${n.groupId}`;
}
