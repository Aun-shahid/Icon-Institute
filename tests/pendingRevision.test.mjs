import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canReviewPendingChanges,
  hasPendingChanges,
  pendingRevisionOf,
  workflowStage,
  workingCopy,
  workingVersion,
} from '../src/lib/pendingRevision.mjs';

const published = () => ({
  id: 'item-1',
  slug: 'original-news-title',
  title: 'Original News Title',
  excerpt: 'Original excerpt',
  cms_status: 'published',
  version: 3,
  review_note: null,
  schedule_publish_at: null,
  updated_by: 'publisher@icon-institute.de',
  updated_at: '2026-12-01T10:00:00Z',
});

const withChanges = (status = 'draft', extra = {}) => ({
  ...published(),
  pending_revision: {
    status,
    version: 5,
    data: { title: 'Updated News Title', excerpt: 'Original excerpt', slug: 'must-be-ignored' },
    review_note: 'Check the headline',
    schedule_publish_at: '2026-12-24T08:00:00Z',
    updated_by: 'editor@icon-institute.de',
    updated_at: '2026-12-09T09:00:00Z',
    ...extra,
  },
});

test('items without a pending revision are left exactly as they are', () => {
  const item = published();

  assert.equal(pendingRevisionOf(item), null);
  assert.equal(hasPendingChanges(item), false);
  assert.equal(workingCopy(item), item);
  assert.equal(workingVersion(item), 3);
  assert.equal(workflowStage(item), 'published');
  // Older API responses: the field is missing or null.
  assert.equal(hasPendingChanges({ ...item, pending_revision: null }), false);
  assert.equal(hasPendingChanges(null), false);
});

test('the working copy shows the pending content without touching the published item', () => {
  const item = withChanges('in_review');
  const before = structuredClone(item);

  const copy = workingCopy(item);

  assert.equal(copy.title, 'Updated News Title');
  assert.equal(copy.version, 5);
  assert.equal(copy.updated_by, 'editor@icon-institute.de');
  assert.equal(copy.review_note, 'Check the headline');
  assert.equal(copy.schedule_publish_at, '2026-12-24T08:00:00Z');
  // Identity and live status never come from the revision.
  assert.equal(copy.id, 'item-1');
  assert.equal(copy.slug, 'original-news-title');
  assert.equal(copy.cms_status, 'published');
  // The object the list holds still describes the live version.
  assert.deepEqual(item, before);
  assert.equal(item.title, 'Original News Title');
});

test('the workflow stage of a published item with changes is the stage of the changes', () => {
  assert.equal(workflowStage(withChanges('draft')), 'draft');
  assert.equal(workflowStage(withChanges('in_review')), 'in_review');
  assert.equal(workflowStage(withChanges('approved')), 'approved');
  assert.equal(workingVersion(withChanges('approved')), 5);
});

test('pending changes of an archived item are kept but cannot be reviewed', () => {
  const item = { ...withChanges('approved'), cms_status: 'archived' };

  assert.equal(hasPendingChanges(item), true);
  assert.equal(canReviewPendingChanges(item), false);
  assert.equal(workflowStage(item), 'archived');
  assert.equal(canReviewPendingChanges(withChanges('approved')), true);
});

test('a malformed or unknown pending revision is ignored', () => {
  assert.equal(hasPendingChanges({ ...published(), pending_revision: { status: 'published', data: {} } }), false);
  assert.equal(hasPendingChanges({ ...published(), pending_revision: { status: 'draft' } }), false);
});

test('the editor is told what a save will and will not do', async () => {
  const { pendingEditNotice, savedMessage } = await import('../src/lib/pendingRevision.mjs');

  // New or unpublished content: no notice, the normal message.
  const draft = { ...published(), cms_status: 'draft' };
  assert.equal(pendingEditNotice(draft), null);
  assert.equal(savedMessage(draft, 'T'), 'Saved “T”.');

  // Published, first edit.
  assert.match(pendingEditNotice(published()), /saved as pending changes/);
  assert.match(savedMessage(published(), 'T'), /published version is unchanged/);

  // Published, continuing an existing revision.
  assert.match(pendingEditNotice(withChanges('in_review')), /pending changes \(In review\), not the published version/);
  assert.match(pendingEditNotice(withChanges('approved')), /returns the changes to Draft/);
  assert.doesNotMatch(pendingEditNotice(withChanges('draft')), /returns the changes to Draft/);
});

test('Publish changes is offered only for Approved changes to a published item', async () => {
  const { canPublishPendingChanges } = await import('../src/lib/pendingRevision.mjs');

  assert.equal(canPublishPendingChanges(withChanges('draft')), false);
  assert.equal(canPublishPendingChanges(withChanges('in_review')), false);
  assert.equal(canPublishPendingChanges(withChanges('approved')), true);
  // No pending changes, or the item is not live: nothing to publish this way.
  assert.equal(canPublishPendingChanges(published()), false);
  assert.equal(canPublishPendingChanges({ ...withChanges('approved'), cms_status: 'archived' }), false);
});
