import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { listPageSchema, pagePath } from '../src/domain/pagination.ts';

test('page requests are bounded and preserve the opaque cursor', () => {
  assert.equal(pagePath('/inbox'), '/inbox?limit=25');
  assert.equal(pagePath('/sent', 'a_B-0'), '/sent?limit=25&cursor=a_B-0');
});

test('accept pages and older array responses while validating every row and cursor', () => {
  const schema = listPageSchema(z.object({ id: z.number() }));
  const items = [{ id: 1 }];
  assert.deepEqual(schema.parse(items), { items, next_cursor: null });
  assert.deepEqual(schema.parse({ items: [], next_cursor: null }), { items: [], next_cursor: null });
  assert.equal(schema.parse({ items, next_cursor: 'a_B-0' }).next_cursor, 'a_B-0');
  for (const bad of [[{}], { items }, { items, next_cursor: '' }, { items, next_cursor: '&limit=999' },
    { items: [{}], next_cursor: null }, { items: Array(26).fill(items[0]), next_cursor: 'a' }]) {
    assert.equal(schema.safeParse(bad).success, false);
  }
});
