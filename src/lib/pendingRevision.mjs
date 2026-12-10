/**
 * Pending changes to a published item.
 *
 * The CMS never edits live content directly: an edit to a published item is
 * stored by the API as `pending_revision` next to the live fields, with its
 * own Draft / In review / Approved status. These helpers read that shape.
 */

const PENDING_STATUSES = ['draft', 'in_review', 'approved'];
const STAGE_LABEL = { draft: 'Draft', in_review: 'In review', approved: 'Approved' };

/** The item's pending revision, or null when it has none. */
export function pendingRevisionOf(item) {
  const pending = item?.pending_revision;
  return pending && PENDING_STATUSES.includes(pending.status) && pending.data
    ? pending
    : null;
}

export function hasPendingChanges(item) {
  return pendingRevisionOf(item) !== null;
}

/**
 * Pending changes can only move through review while the item itself is
 * published (an archived item keeps them, paused).
 */
export function canReviewPendingChanges(item) {
  return hasPendingChanges(item) && item.cms_status === 'published';
}

/**
 * Pending changes can be published only once they are Approved — never while
 * Draft or In review, whatever the user's role. (The API enforces the same
 * rule; this only decides whether the button is offered.)
 */
export function canPublishPendingChanges(item) {
  return canReviewPendingChanges(item) && item.pending_revision.status === 'approved';
}

/**
 * The item as it will look once its pending changes are published — what the
 * editor form and the preview show. Without pending changes it is the item
 * itself. The live fields of the original object are never modified.
 */
export function workingCopy(item) {
  const pending = pendingRevisionOf(item);
  if (!pending) return item;
  return {
    ...item,
    ...pending.data,
    id: item.id,
    slug: item.slug,
    cms_status: item.cms_status,
    pending_revision: item.pending_revision,
    version: pending.version,
    review_note: pending.review_note ?? null,
    schedule_publish_at: pending.schedule_publish_at ?? null,
    updated_by: pending.updated_by ?? item.updated_by,
    updated_at: pending.updated_at ?? item.updated_at,
  };
}

/** Newest version number in use; sent with a save so a stale form is refused. */
export function workingVersion(item) {
  return pendingRevisionOf(item)?.version ?? item.version;
}

/** Where the item stands in the approval workflow: its pending changes' stage, else its own status. */
export function workflowStage(item) {
  return canReviewPendingChanges(item) ? item.pending_revision.status : item.cms_status;
}

/** One-line explanation of what the editor is working on, for the edit dialog. */
export function pendingEditNotice(item) {
  const pending = pendingRevisionOf(item);
  if (pending) {
    return (
      `You are editing pending changes (${STAGE_LABEL[pending.status]}), not the published version. ` +
      'The website keeps showing the published version until these changes are approved and published.' +
      (pending.status === 'approved'
        ? ' Saving now returns the changes to Draft, so they need approval again.'
        : '')
    );
  }
  if (item.cms_status === 'published') {
    return (
      'This item is published. Your changes will be saved as pending changes — the website keeps ' +
      'showing the current version until they are approved and published.'
    );
  }
  return null;
}

/** Message shown after saving an edit. */
export function savedMessage(item, title) {
  return item.cms_status === 'published' || hasPendingChanges(item)
    ? `Saved pending changes to “${title}”. The published version is unchanged — submit the changes for review when ready.`
    : `Saved “${title}”.`;
}
