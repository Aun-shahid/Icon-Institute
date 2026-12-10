import assert from 'node:assert/strict';
import test from 'node:test';
import {
  draftPreviewHref,
  fetchWorkflowItems,
  prioritizePreviewItem,
} from '../src/lib/workflowQueue.mjs';

test('Active Workflow loads all pages for Draft, In Review, and Approved only', async () => {
  const calls = [];
  const list = async ({ cms_status, pending_status, page, page_size }) => {
    calls.push({ cms_status, pending_status, page, page_size });
    // Published items with pending changes are a separate query (below).
    if (pending_status) return { items: [], total_pages: 1 };
    return {
      items: [`${cms_status}-${page}`],
      total_pages: 2,
    };
  };

  const items = await fetchWorkflowItems(list, 'active');

  assert.deepEqual(items, [
    'draft-1',
    'draft-2',
    'in_review-1',
    'in_review-2',
    'approved-1',
    'approved-2',
  ]);
  const statusCalls = calls.filter((call) => call.cms_status);
  assert.deepEqual(
    [...new Set(statusCalls.map((call) => call.cms_status))],
    ['draft', 'in_review', 'approved']
  );
  assert.equal(statusCalls.length, 6);
  assert.ok(calls.every((call) => call.page_size === 100));
  // Published is never requested by status: the only other query is for pending changes.
  assert.deepEqual(
    calls.filter((call) => !call.cms_status).map((call) => call.pending_status),
    ['any']
  );
});

test('Active Workflow also lists published items that have pending changes', async () => {
  const withChanges = (id, status) => ({
    id,
    cms_status: 'published',
    pending_revision: { status, version: 2, data: { title: `${id} changed` } },
  });
  const list = async ({ cms_status, pending_status, page }) => {
    if (pending_status === 'any') {
      return {
        items: [withChanges(`live-${page}`, page === 1 ? 'draft' : 'in_review')],
        total_pages: 2,
      };
    }
    return { items: cms_status === 'draft' ? [{ id: 'new-draft', cms_status }] : [], total_pages: 1 };
  };

  const items = await fetchWorkflowItems(list, 'active');

  assert.deepEqual(items.map((item) => item.id), ['new-draft', 'live-1', 'live-2']);
});

test('a stage filter includes pending changes in that stage, and only those', async () => {
  const calls = [];
  const list = async (params) => {
    calls.push(params);
    return {
      items: params.pending_status
        ? [{ id: 'live', cms_status: 'published', pending_revision: { status: 'approved', version: 3, data: {} } }]
        : [{ id: 'new', cms_status: 'approved' }],
      total_pages: 1,
    };
  };

  const items = await fetchWorkflowItems(list, 'approved');

  assert.deepEqual(items.map((item) => item.id), ['new', 'live']);
  assert.deepEqual(
    calls.map(({ cms_status, pending_status }) => ({ cms_status, pending_status })),
    [
      { cms_status: 'approved', pending_status: undefined },
      { cms_status: undefined, pending_status: 'approved' },
    ]
  );
});

test('an API that ignores the pending filter cannot flood the queue with published items', async () => {
  // An older API returns its normal, unfiltered list for the unknown parameter.
  const list = async ({ cms_status, pending_status }) => ({
    items: pending_status
      ? [{ id: 'plain-published', cms_status: 'published' }]
      : cms_status === 'draft'
        ? [{ id: 'new-draft', cms_status }]
        : [],
    total_pages: 1,
  });

  const items = await fetchWorkflowItems(list, 'active');

  assert.deepEqual(items.map((item) => item.id), ['new-draft']);
});

test('All stages remains unfiltered and fetches every API page', async () => {
  const calls = [];
  const list = async (params) => {
    calls.push(params);
    return {
      items: [params.page === 1 ? 'published' : 'archived'],
      total_pages: 2,
    };
  };

  const items = await fetchWorkflowItems(list, '');

  assert.deepEqual(items, ['published', 'archived']);
  assert.ok(calls.every((call) => !('cms_status' in call)));
  assert.ok(calls.every((call) => !('pending_status' in call)));
});

test('an individual stage filters only that status and paginates it', async () => {
  const calls = [];
  const list = async (params) => {
    calls.push(params);
    return { items: [params.page], total_pages: 2 };
  };

  const items = await fetchWorkflowItems(list, 'in_review');

  assert.deepEqual(items, [1, 2]);
  assert.ok(calls.filter((call) => !call.pending_status).every((call) => call.cms_status === 'in_review'));
  assert.ok(calls.filter((call) => call.pending_status).every((call) => call.pending_status === 'in_review'));
});

test('preview shortcut targets the selected type and content item', () => {
  assert.equal(
    draftPreviewHref('jobs', 'job/id'),
    '/admin/drafts?type=jobs&id=job%2Fid'
  );
});

test('a directly requested preview stays selectable even if the draft list excludes it', () => {
  const publishedItem = { id: 'published-id', cms_status: 'published' };
  const drafts = [{ id: 'draft-id', cms_status: 'draft' }];

  assert.deepEqual(prioritizePreviewItem(drafts, publishedItem), [
    publishedItem,
    ...drafts,
  ]);
});
