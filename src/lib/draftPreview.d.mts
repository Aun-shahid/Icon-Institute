export function draftPreviewItems<
  T extends { id: string; cms_status: string; pending_revision?: unknown }
>(
  items: readonly T[],
  requestedItem?: T | null
): T[];
