import assert from 'node:assert/strict';
import test from 'node:test';
import { androidAnomalies } from './android-vitals.mjs';

test('checks all Play pages and counts only crash and ANR anomalies', async () => {
  const counts = await androidAnomalies('fixture', async (url) => {
    assert.ok(url.searchParams.get('filter').startsWith('activeBetween('));
    return Response.json(url.searchParams.has('pageToken') ? {
      anomalies: [{ metricSet: 'apps/app/anrRateMetricSet' }, { metricSet: 'apps/app/other' }],
    } : { anomalies: [{ metricSet: 'apps/app/crashRateMetricSet' }], nextPageToken: 'next' });
  });
  assert.deepEqual(counts, { crashes: 1, anrs: 1 });
  assert.deepEqual(await androidAnomalies('fixture', async () => Response.json({})), { crashes: 0, anrs: 0 });
});
test('missing credentials, denied access and invalid reports cannot pass', async () => {
  await assert.rejects(androidAnomalies(''));
  await assert.rejects(androidAnomalies('fixture', async () => new Response('', { status: 403 })));
  await assert.rejects(androidAnomalies('fixture', async () => Response.json({ anomalies: [{}] })));
});
