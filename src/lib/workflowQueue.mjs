const ACTIVE_STATUSES = ['draft', 'in_review', 'approved'];
const PAGE_SIZE = 100;

export async function fetchWorkflowItems(list, stage) {
  const statuses = stage === 'active' ? ACTIVE_STATUSES : [stage || undefined];

  const results = await Promise.all(
    statuses.map(async (status) => {
      const paramsForPage = (page) => ({
        ...(status ? { cms_status: status } : {}),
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
      return [firstPage, ...remainingPages].flatMap((page) => page.items);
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
