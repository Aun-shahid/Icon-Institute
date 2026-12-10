export function draftPreviewItems(items, requestedItem = null) {
  const nonPublishedItems = items.filter((item) => item.cms_status !== 'published');
  const visibleItems = nonPublishedItems.length ? nonPublishedItems : items;

  return requestedItem
    ? [requestedItem, ...visibleItems.filter((item) => item.id !== requestedItem.id)]
    : visibleItems;
}
