export type PendingRevisionShape = {
  status: 'draft' | 'in_review' | 'approved';
  version: number;
  data: Record<string, unknown>;
  review_note?: string | null;
  schedule_publish_at?: string | null;
  updated_by?: string | null;
  updated_at?: string | null;
};

type WithPending = { pending_revision?: PendingRevisionShape | null };

export function pendingRevisionOf<T extends WithPending>(
  item: T | null | undefined
): NonNullable<T['pending_revision']> | null;

export function hasPendingChanges(item: WithPending | null | undefined): boolean;

export function canReviewPendingChanges(
  item: WithPending & { cms_status: string }
): boolean;

export function canPublishPendingChanges(
  item: WithPending & { cms_status: string }
): boolean;

export function workingCopy<T extends WithPending>(item: T): T;

export function workingVersion(item: WithPending & { version: number }): number;

export function workflowStage<S extends string>(
  item: WithPending & { cms_status: S }
): S | PendingRevisionShape['status'];

export function pendingEditNotice(
  item: WithPending & { cms_status: string }
): string | null;

export function savedMessage(
  item: WithPending & { cms_status: string },
  title: string
): string;
