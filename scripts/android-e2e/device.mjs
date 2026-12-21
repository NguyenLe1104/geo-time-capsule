import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const app = 'com.geotimecapsule.app';
const env = process.env;

export function checkFlags(flags) {
  const allowed = ['--permissions', '--geofence', '--sample-gps'];
  assert.ok(flags.every(flag => allowed.includes(flag)), 'unknown option');
  assert.ok(!flags.includes('--permissions') || flags.length === 1, 'run --permissions separately');
  assert.ok(!flags.includes('--sample-gps') || flags.includes('--geofence'), 'use --sample-gps with --geofence');
}

export function checkTarget(config) {
  assert.equal(config.GEO_QA_DEVICE, 'disposable', 'Use a dedicated lab emulator');
  assert.match(config.ANDROID_SERIAL ?? '', /^emulator-\d{4,5}$/);
  assert.match(config.GEO_QA_SHA256 ?? '', /^[a-f0-9]{64}$/i);
  assert.ok(!config.CAPSULE_SMOKE_API && !config.CAPSULE_SMOKE_ISSUER && !config.CAPSULE_SMOKE_PASSWORD);
  if (config.GEO_LD_CONSOLE) {
    assert.match(config.GEO_LD_INDEX ?? '', /^\d+$/);
    assert.equal(Number(config.ANDROID_SERIAL.slice(9)), 5554 + 2 * Number(config.GEO_LD_INDEX));
  }
}

export function checkReverse(output, offset = '0') {
  assert.match(offset, /^\d{1,5}$/);
  assert.ok(Number(offset) <= 65535 - 19000);
  const pairs = output.trim().split(/\r?\n/).map(line => line.trim().split(/\s+/).slice(-2).join(' '));
  for (const port of [18080, 18081, 19000]) {
    assert.ok(pairs.includes('tcp:' + port + ' tcp:' + (port + Number(offset))));
  }
}

// Android supplies bounds in screen pixels. Avoid fixed taps tied to one DPI.
export function controls(xml) {
  return Array.from(xml.matchAll(/<node ([^>]+)>/g), ([, raw]) => {
    const attrs = Object.fromEntries(Array.from(raw.matchAll(/([\w-]+)="([^"]*)"/g), m => m.slice(1)));
    const [left, top, right, bottom] = (attrs.bounds?.match(/\d+/g) ?? []).map(Number);
    return {
      ...attrs, label: attrs['content-desc'] || attrs.text || '',
      x: Math.floor((left + right) / 2), y: Math.floor((top + bottom) / 2),
    };
  }).filter(item => Number.isFinite(item.x) && Number.isFinite(item.y));
}

export function android(dir) {
  checkTarget(env);
  const serial = env.ANDROID_SERIAL;
  const options = { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4_000_000 };
  const run = (args, extra) => execFileSync(env.ADB ?? 'adb', ['-s', serial, ...args], { ...options, ...extra });
  const shell = (...args) => run(['shell', ...args.map(String)]);
  const input = (...args) => shell('input', ...args);
  const key = name => input('keyevent', 'KEYCODE_' + name);
  const type = value => {
    assert.match(value, /^[a-zA-Z0-9.-]+$/);
    input('text', value);
  };
  const screen = () => controls(run(['exec-out', 'uiautomator', 'dump', '/dev/tty']));
  const see = async (match, timeout = 18000) => {
    const end = Date.now() + timeout;
    do {
      const node = screen().find(typeof match === 'string'
        ? item => item.package === app && item.label === match
        : match);
      if (node) return node;
      await delay(350);
    } while (Date.now() < end);
    throw new Error('UI timeout');
  };
  const tap = async match => {
    const item = await see(match);
    input('tap', item.x, item.y);
    await delay(350);
  };
  function dimensions() {
    const [width, height] = shell('wm', 'size').trim().split(' ').at(-1).split('x').map(Number);
    return { x: Math.floor(width / 2), height };
  }
  async function scrollTo(label, up = false) {
    const { x, height } = dimensions();
    for (let n = 0; n < 8; n++) {
      if (screen().some(item => item.label.startsWith(label) && item.y < height * 0.93)) return;
      input('swipe', x, Math.floor(height * (up ? 0.3 : 0.82)), x, Math.floor(height * (up ? 0.85 : 0.4)), 500);
      await delay(300);
    }
    throw new Error('UI timeout');
  }
  async function inboxRow(title, open = false) {
    const { x, height } = dimensions();
    // A tab can retain both its scroll position and results while a new page is loading.
    await scrollTo('Hộp đến', true);
    for (let i = 0; i < 80; i++) {
      const items = screen();
      const row = items.findIndex(item => item.label === title);
      if (row >= 0) {
        if (!open) return;
        const button = items.slice(row + 1).find(item => item.label === 'Xem cách mở. ' + title);
        if (button && button.y < height * 0.88) {
          input('tap', button.x, button.y);
          await delay(500);
          await see('Xác nhận vị trí và mở');
          await see(title);
          return;
        }
      }
      const next = items.find(item => item.label === 'Trang tiếp' && item.enabled === 'true');
      if (next && row < 0) {
        input('tap', next.x, next.y);
        await delay(700);
        await see('Hộp đến');
      } else {
        const from = Math.floor(height * 0.8);
        input('swipe', x, from, x, Math.floor(height * (row < 0 ? 0.4 : 0.6)), 520);
        await delay(300);
      }
    }
    throw new Error('UI timeout');
  }
  const move = async ({ longitude, latitude }) => {
    if (env.GEO_LD_CONSOLE) {
      execFileSync(env.GEO_LD_CONSOLE, ['locate', '--index', env.GEO_LD_INDEX, '--LLI', longitude + ',' + latitude], options);
    } else {
      assert.match(run(['emu', 'geo', 'fix', String(longitude), String(latitude)]), /OK/);
    }
    await delay(1400);
  };
  function capture(name) {
    const nodes = screen();
    if (!nodes.some(item => item.package === app) || nodes.some(item => item.password === 'true')) return;
    writeFileSync(join(dir, name + '.png'), run(['exec-out', 'screencap', '-p'], { encoding: 'buffer' }));
  }
  function preflight() {
    const path = shell('pm', 'path', app).split(/\r?\n/)[0].replace(/^package:/, '');
    assert.match(path, /^\/data\/app\/[A-Za-z0-9~+_./=-]+\/base\.apk$/);
    const sha256 = shell('sha256sum', path).slice(0, 64);
    assert.match(sha256, /^[a-f0-9]{64}$/);
    assert.equal(sha256, env.GEO_QA_SHA256.toLowerCase());
    checkReverse(run(['reverse', '--list']), env.GEO_QA_PORT_OFFSET);
    shell('monkey', '-p', app, '1');
    return { sha256, android: shell('getprop', 'ro.build.version.release').trim() };
  }
  function grantLocation() {
    for (const name of ['COARSE', 'FINE']) shell('pm', 'grant', app, 'android.permission.ACCESS_' + name + '_LOCATION');
  }
  function flow(name, title, note) {
    const args = ['--device', serial, 'test', '--test-output-dir', dir, '--debug-output', dir,
      '--format', 'JUNIT', '--output', join(dir, name + '.xml'), '.maestro/' + name + '.yaml'];
    // cmd is required for the Windows .bat launcher. Only fixed arguments and validated IDs reach it.
    const windows = process.platform === 'win32';
    assert.ok(args.every(arg => /^[a-zA-Z0-9.\\/_-]+$/.test(arg)));
    execFileSync(windows ? 'cmd.exe' : 'maestro', windows ? ['/d', '/c', 'maestro.bat', ...args] : args, {
      ...options, timeout: 180000, env: { ...env, MAESTRO_TITLE: title, MAESTRO_NOTE: note, MAESTRO_CLI_NO_ANALYTICS: '1' },
    });
  }
  async function readQR() {
    const { default: jsQR } = await import('jsqr');
    const { PNG } = await import('pngjs');
    const image = PNG.sync.read(run(['exec-out', 'screencap', '-p'], { encoding: 'buffer' }));
    const decoded = jsQR(new Uint8ClampedArray(image.data), image.width, image.height);
    assert.ok(decoded);
    const link = new URL(decoded.data);
    const code = link.protocol === 'https:' && link.pathname === '/invite' ? link.hash.slice(1)
      : link.protocol === app + ':' && link.hostname === 'invite' ? link.searchParams.get('code') : null;
    assert.match(code ?? '', /^[0-9a-f-]{36}$/);
    return code;
  }
  return { preflight, see, tap, screen, capture, key, type, move, grantLocation, flow, readQR, inboxRow, scrollTo, shell };
}
