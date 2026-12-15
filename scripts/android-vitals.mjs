// Run as a scheduled production check with a short-lived OAuth token.
import { z } from 'zod';

const response = z.object({
  anomalies: z.array(z.object({ metricSet: z.string() })).default([]),
  nextPageToken: z.string().optional(),
});

export async function androidAnomalies(token, call = fetch, now = new Date()) {
  if (!token) throw Error('Missing Play Reporting credential');
  const url = new URL('https://playdeveloperreporting.googleapis.com/v1beta1/apps/com.geotimecapsule.app/anomalies');
  const yesterday = new Date(now.valueOf() - 86400000);
  url.searchParams.set('filter', 'activeBetween("' + yesterday.toISOString() + '", "' + now.toISOString() + '")');
  url.searchParams.set('pageSize', '100');
  const counts = { crashes: 0, anrs: 0 };
  for (let page = 0; page < 100; page++) {
    const result = await call(url, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10000), redirect: 'error',
    });
    if (!result.ok) throw Error('Play Reporting HTTP ' + result.status);
    const data = response.parse(await result.json());
    for (const { metricSet } of data.anomalies) {
      if (metricSet.endsWith('/crashRateMetricSet')) counts.crashes++;
      if (metricSet.endsWith('/anrRateMetricSet')) counts.anrs++;
    }
    if (!data.nextPageToken) return counts;
    url.searchParams.set('pageToken', data.nextPageToken);
  }
  throw Error('Play Reporting paging limit');
}

if (process.argv[1]?.endsWith('android-vitals.mjs')) {
  try {
    const counts = await androidAnomalies(process.env.PLAY_REPORTING_TOKEN);
    console.log('Android vitals anomalies in past 24h', counts);
    if (counts.crashes || counts.anrs) process.exitCode = 1;
  } catch {
    console.error('Android vitals unavailable. Check the Play Reporting service and credentials.');
    process.exitCode = 2;
  }
}
