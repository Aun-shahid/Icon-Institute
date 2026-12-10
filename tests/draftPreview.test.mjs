import assert from 'node:assert/strict';
import test from 'node:test';
import { draftPreviewItems } from '../src/lib/draftPreview.mjs';

test('normal preview lists keep non-published items, including Archived', () => {
  const items = [
    { id: 'draft', cms_status: 'draft' },
    { id: 'in-review', cms_status: 'in_review' },
    { id: 'approved', cms_status: 'approved' },
    { id: 'published', cms_status: 'published' },
    { id: 'archived', cms_status: 'archived' },
  ];

  assert.deepEqual(
    draftPreviewItems(items).map((item) => item.id),
    ['draft', 'in-review', 'approved', 'archived']
  );
});

test('a Published item with pending changes is listed, a plain Published item is not', () => {
  const items = [
    { id: 'draft', cms_status: 'draft' },
    { id: 'published', cms_status: 'published' },
    {
      id: 'published-with-changes',
      cms_status: 'published',
      pending_revision: { status: 'in_review', version: 4, data: { title: 'New title' } },
    },
  ];

  assert.deepEqual(
    draftPreviewItems(items).map((item) => item.id),
    ['draft', 'published-with-changes']
  );
});

test('normal preview lists fall back to Published only when no other status exists', () => {
  const items = [{ id: 'published', cms_status: 'published' }];

  assert.deepEqual(draftPreviewItems(items), items);
});

test('a directly requested Published item is shown without adding Published items to the normal list', () => {
  const items = [
    { id: 'draft', cms_status: 'draft' },
    { id: 'published', cms_status: 'published' },
  ];
  const requestedItem = { id: 'published', cms_status: 'published' };

  assert.deepEqual(
    draftPreviewItems(items, requestedItem).map((item) => item.id),
    ['published', 'draft']
  );
  assert.deepEqual(
    draftPreviewItems(items).map((item) => item.id),
    ['draft']
  );
});
