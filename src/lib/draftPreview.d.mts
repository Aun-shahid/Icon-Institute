export function draftPreviewItems<T extends { id: string; cms_status: string }>(
  items: readonly T[],
  requestedItem?: T | null
): T[];
