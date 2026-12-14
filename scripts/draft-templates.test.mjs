import assert from 'node:assert/strict';
import { test } from 'node:test';

import { draftTemplateValues } from '../src/domain/draft-templates.ts';

const leapDay = new Date(2028, 1, 29, 8, 45);

test('birthday suggests tomorrow at 18:00 in local time', () => {
  const draft = draftTemplateValues('birthday', leapDay.getTime(), 'alice');
  assert.equal(draft.unlockAt, new Date(2028, 2, 1, 18).toISOString());
  assert.equal(draft.audience, undefined);
});

test('old cafe suggests the next Saturday at 17:00', () => {
  const draft = draftTemplateValues('old-cafe', leapDay.getTime(), 'alice');
  assert.equal(draft.unlockAt, new Date(2028, 2, 4, 17).toISOString());
  assert.equal(draft.audience, undefined);

  const saturday = new Date(2026, 11, 19, 9);
  const followingWeek = draftTemplateValues('old-cafe', saturday.getTime(), 'alice');
  assert.equal(followingWeek.unlockAt, new Date(2026, 11, 26, 17).toISOString());
});

test('next year uses February 28 when needed and sends a private box to the current account', () => {
  const draft = draftTemplateValues('next-year', leapDay.getTime(), 'alice');
  assert.equal(draft.unlockAt, new Date(2029, 1, 28, 8, 45).toISOString());
  assert.equal(draft.audience, 'recipient');
  assert.equal(draft.username, 'alice');
});
