export function draftPreviewItems(items, requestedItem = null) {
  // A published item with pending changes has something unpublished to preview.
  const nonPublishedItems = items.filter(
    (item) => item.cms_status !== 'published' || Boolean(item.pending_revision)
  );
  const visibleItems = nonPublishedItems.length ? nonPublishedItems : items;

  return requestedItem
    ? [requestedItem, ...visibleItems.filter((item) => item.id !== requestedItem.id)]
    : visibleItems;
}
