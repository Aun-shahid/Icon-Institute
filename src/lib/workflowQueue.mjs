const ACTIVE_STATUSES = ['draft', 'in_review', 'approved'];
const PAGE_SIZE = 100;

/**
 * Published items whose pending changes are in the requested stage. They keep
 * the status "published", so the status filter alone would miss them.
 * "All stages" is unfiltered and already contains them.
 */
function pendingFilterFor(stage) {
  if (stage === 'active') return 'any';
  return ACTIVE_STATUSES.includes(stage) ? stage : null;
}

export async function fetchWorkflowItems(list, stage) {
  const statuses = stage === 'active' ? ACTIVE_STATUSES : [stage || undefined];
  const pendingStatus = pendingFilterFor(stage);
  const filters = [
    ...statuses.map((status) => (status ? { cms_status: status } : {})),
    ...(pendingStatus ? [{ pending_status: pendingStatus }] : []),
  ];

  const results = await Promise.all(
    filters.map(async (filter) => {
      const paramsForPage = (page) => ({
        ...filter,
        page,
        page_size: PAGE_SIZE,
      });
      const firstPage = await list(paramsForPage(1));
      const remainingPages = await Promise.all(
        Array.from(
          { length: Math.max(0, firstPage.total_pages - 1) },
          (_, index) => list(paramsForPage(index + 2))
        )
      );
      const items = [firstPage, ...remainingPages].flatMap((page) => page.items);
      // An API that does not know the pending filter yet ignores it and returns
      // every item; only keep the ones that really carry pending changes.
      return filter.pending_status
        ? items.filter((item) => Boolean(item?.pending_revision))
        : items;
    })
  );

  return results.flat();
}

export function draftPreviewHref(type, id) {
  const params = new URLSearchParams({ type, id });
  return `/admin/drafts?${params.toString()}`;
}

export function prioritizePreviewItem(items, target) {
  return target ? [target, ...items.filter((item) => item.id !== target.id)] : items;
}
