export type WorkflowListParams = {
  cms_status?: string;
  /** Published items with pending changes: 'any' or one stage. */
  pending_status?: string;
  page: number;
  page_size: number;
};

export type WorkflowPage<T> = {
  items: T[];
  total_pages: number;
};

export type WorkflowList<T> = (
  params: WorkflowListParams
) => Promise<WorkflowPage<T>>;

export function fetchWorkflowItems<T>(
  list: WorkflowList<T>,
  stage: string
): Promise<T[]>;

export function draftPreviewHref(
  type: 'news' | 'jobs' | 'projects',
  id: string
): string;

export function prioritizePreviewItem<T extends { id: string }>(
  items: T[],
  target: T | null
): T[];
