import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const sampler = 'lab.geoqa.sampling';
const app = 'com.geotimecapsule.app';

export function countActivities(log, since) {
  const counts = { resumes: 0, permissionScreens: 0 };
  for (const line of log.split('\n')) {
    const time = Number(line.trim().split(/\s+/)[0]);
    if (!Number.isFinite(time) || time < since) continue;
    if (line.includes('am_resume_activity:') && line.includes(app + '/')) counts.resumes++;
    if (line.includes('am_pause_activity:') && line.includes('GrantPermissionsActivity')) counts.permissionScreens++;
  }
  return counts;
}

export async function exerciseAlerts({ ui, alice, bob, recipient, request, step, report }) {
  const center = { latitude: randomInt(-45000, 45000) / 1000, longitude: randomInt(-120000, 120000) / 1000 };
  const outside = { ...center, latitude: center.latitude + 0.006 };
  const id = randomUUID();
  const title = 'Fence' + id.slice(0, 8);
  const notifications = () => ui.shell('dumpsys', 'notification').split('\n').filter(line =>
    line.includes('NotificationRecord(') && line.includes(app) && line.includes('nearby-capsules')).length;
  const bringBack = () => ui.shell('monkey', '-p', app, '1');
  const background = async () => {
    ui.key('HOME');
    await delay(2000);
  };

  await step('single-pin', async () => {
    await request(alice, '/v1/capsules', {
      id, title, message: randomUUID(), center, radius_m: 100, visibility: 'private',
      recipient_id: recipient, discovery_mode: 'pin', unlock_at: new Date(Date.now() - 30000).toISOString(),
    }, 201);
    await request(alice, '/v1/capsules/' + id + '/publish', {});
    const cards = await request(bob, '/v1/discovery/nearby', outside);
    assert.deepEqual(cards.map(card => card.id), [id]);
    assert.ok(cards[0].distance_m > 150);
    ui.grantLocation();
    await ui.move(outside);
    await ui.tap('Quanh đây');
    await ui.scrollTo('Bật báo hộp gần đây');
    await ui.tap('Bật báo hộp gần đây');
    await ui.see('Tắt báo hộp gần đây');
    await ui.scrollTo('Tìm hộp gần tôi', true);
    await ui.tap('Tìm hộp gần tôi');
    await ui.scrollTo('Cách ');
    await ui.see(title);
    ui.capture('registered');
  }, true);

  await step('resume-without-permission-loop', async () => {
    await background();
    await ui.move({ ...center, latitude: center.latitude + 0.011 });
    const since = Number(ui.shell('date', '+%s').trim());
    bringBack();
    await delay(10000);
    const events = ui.shell('logcat', '-b', 'events', '-d', '-v', 'epoch', '-t', '2000',
      'am_resume_activity:I', 'am_pause_activity:I', '*:S');
    const counts = countActivities(events, since);
    report.activity = counts;
    assert.ok(counts.resumes >= 1 && counts.resumes <= 2);
    assert.equal(counts.permissionScreens, 0);
    // Refreshing the diagram on resume can put the distance line below the fold.
    await ui.scrollTo('Cách ');
    await ui.see(title);
    await ui.see(item => Number(item.label.match(/^Cách (\d+) m · Bán kính mở 100 m$/)?.[1]) > 1000);
  }, true);

  await step('background-entry', async () => {
    await background();
    const sampleGPS = process.argv.includes('--sample-gps');
    try {
      if (sampleGPS) {
        ui.shell('monkey', '-p', sampler, '1');
        await ui.see(item => item.package === sampler);
        report.sampler = 'Foreground GPS listener on dedicated emulator';
      }
      const initial = notifications();
      for (let i = 0; i < 30; i++) {
        await ui.move({ ...center, latitude: center.latitude + (i % 3) * 0.00001 });
        await delay(4500);
        const count = notifications();
        if (count <= initial) continue;
        const resumed = ui.shell('dumpsys', 'activity', 'activities').split('\n')
          .find(line => line.includes('mResumedActivity'));
        assert.ok(resumed && !resumed.includes(app));
        if (sampleGPS) {
          assert.ok(resumed.includes(sampler));
          const counter = await ui.see(item => item.package === sampler && /^GPS samples [1-9]\d*$/.test(item.label));
          report.samples = Number(counter.label.split(' ').at(-1));
        }
        assert.equal(count, initial + 1);
        return;
      }
      throw new Error('UI timeout');
    } finally {
      bringBack();
    }
  });
  await step('disable-nearby', async () => {
    await ui.scrollTo('Tắt báo hộp gần đây');
    await ui.tap('Tắt báo hộp gần đây');
    await ui.see('Bật báo hộp gần đây');
    await ui.tap('Trang chủ');
    await ui.see('@bob');
  }, true);
}
