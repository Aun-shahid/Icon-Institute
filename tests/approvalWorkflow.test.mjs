import assert from 'node:assert/strict';
import test from 'node:test';
import {
  draftPreviewHref,
  fetchWorkflowItems,
  prioritizePreviewItem,
} from '../src/lib/workflowQueue.mjs';

test('Active Workflow loads all pages for Draft, In Review, and Approved only', async () => {
  const calls = [];
  const list = async ({ cms_status, page, page_size }) => {
    calls.push({ cms_status, page, page_size });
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
  assert.deepEqual(
    [...new Set(calls.map((call) => call.cms_status))],
    ['draft', 'in_review', 'approved']
  );
  assert.equal(calls.length, 6);
  assert.ok(calls.every((call) => call.page_size === 100));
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
});

test('an individual stage filters only that status and paginates it', async () => {
  const calls = [];
  const list = async (params) => {
    calls.push(params);
    return { items: [params.page], total_pages: 2 };
  };

  const items = await fetchWorkflowItems(list, 'in_review');

  assert.deepEqual(items, [1, 2]);
  assert.ok(calls.every((call) => call.cms_status === 'in_review'));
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
