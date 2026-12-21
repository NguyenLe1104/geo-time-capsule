// Browser-only QA. Install playwright-core outside the project, set NODE_PATH.
import { createRequire } from 'node:module';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { adminAPI, issuer } from './lab-access.mjs';
import { eraseIdentity } from './erase-identity.mjs';
import { login, request } from './smoke.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const admin = await adminAPI();
const username = 'qareg' + randomBytes(6).toString('hex');
const address = username + '@example.test';
const password = () => randomBytes(24).toString('base64url');
const initial = password(), replacement = password();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let step = 'start';
async function start(method) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
  page.setDefaultTimeout(5000);
  const options = new URLSearchParams({
    client_id: 'capsule-mobile', redirect_uri: 'com.geotimecapsule.app://oauthredirect',
    response_type: 'code', scope: 'openid profile', state: randomUUID(),
    code_challenge_method: 'S256', code_challenge: createHash('sha256').update(password()).digest('base64url'),
  });
  if (method === 'register') options.set('prompt', 'create');
  const path = method === 'recover' ? 'forgot-credentials' : 'auth';
  await page.goto(issuer + '/protocol/openid-connect/' + path + '?' + options);
  assert.equal(await page.locator('html').getAttribute('lang'), 'vi');
  assert.equal(await page.locator('#kc-header-wrapper').innerText(), 'Hộp thời gian');
  assert.equal(await page.locator('#kc-header-wrapper').evaluate(el => getComputedStyle(el).color), 'rgb(20, 29, 45)');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return page;
}

const seen = new Set();
async function mailLink(subject) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const base = 'http://127.0.0.1:18025/api/v1/';
    const inbox = await (await fetch(base + 'messages')).json();
    const letter = inbox.messages.find((m) => !seen.has(m.ID) && m.To.some((to) => to.Address === address));
    if (letter) {
      seen.add(letter.ID);
      const content = await (await fetch(base + 'message/' + letter.ID)).json();
      assert.ok(content.Subject.includes(subject), 'Vietnamese email subject');
      assert.ok(content.HTML.includes('quay lại ứng dụng'), 'Vietnamese email body');
      const link = content.HTML.match(/href="([^"]+login-actions[^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
      assert.ok(link?.startsWith(issuer + '/login-actions/'));
      return link;
    }
    await delay(400);
  }
  throw Error('missing email');
}
async function setPassword(page, value) {
  await page.locator('#password-new').fill(value);
  await page.locator('#password-confirm').fill(value);
  await page.locator('form [type=submit]').last().click();
  await delay(800);
}
let page;
try {
  page = await start('login');
  assert.equal(await page.locator('#kc-page-title').innerText(), 'Đăng nhập');
  assert.equal(await page.locator('a[href*="registration"]').count(), 1);
  assert.equal(await page.locator('a[href*="reset-credentials"]').count(), 1);
  await page.close();
  step = 'registration';
  page = await start('register');
  assert.equal(await page.locator('#kc-page-title').innerText(), 'Tạo tài khoản');
  for (const [id, value] of Object.entries({ username, email: address })) {
    await page.locator('#' + id).fill(value);
  }
  if (await page.locator('#password').count()) {
    await page.locator('#password').fill(initial);
    await page.locator('#password-confirm').fill(initial);
  }
  await page.locator('form [type=submit]').last().click();
  step = 'verification';
  const verification = await mailLink('Xác minh email');
  step = 'verify from a separate browser session';
  const otherDevice = await browser.newPage({ viewport: { width: 360, height: 740 } });
  otherDevice.setDefaultTimeout(5000);
  await otherDevice.goto(verification);
  assert.equal(await otherDevice.locator('#kc-page-title').innerText(), 'Xác nhận địa chỉ email');
  await otherDevice.locator('a[href*="login-actions"]').click();
  await delay(650);
  await otherDevice.close();
  await page.close();
  step = 'verified PKCE';
  const [user] = await admin('/users?exact=true&username=' + username);
  assert.ok(user.emailVerified);
  const profile = await request(await login(username, initial), '/v1/me');
  assert.equal((await request(await login(address, initial), '/v1/me')).id, profile.id);
  console.log('Verified lab email and first PKCE login.');
  step = 'sign into browser by email';
  page = await start('login');
  await page.locator('#username').fill(address);
  await page.locator('#password').fill(initial);
  const authenticated = page.waitForResponse(response => response.request().method() === 'POST'
    && response.url().startsWith(issuer + '/login-actions/'));
  await page.locator('#kc-login').click({ noWaitAfter: true });
  assert.equal((await authenticated).status(), 302);
  step = 'sign out of browser without an app token';
  const logout = new URLSearchParams({
    client_id: 'capsule-mobile', post_logout_redirect_uri: 'com.geotimecapsule.app://oauthredirect',
  });
  await page.goto(issuer + '/protocol/openid-connect/logout?' + logout);
  assert.equal(await page.locator('#kc-page-title').innerText(), 'Đăng xuất');
  const confirmed = page.waitForResponse(response => response.request().method() === 'POST'
    && response.url().startsWith(issuer + '/protocol/openid-connect/logout'));
  await page.locator('#kc-logout-confirm [type=submit]').click({ noWaitAfter: true });
  assert.equal((await confirmed).headers().location, 'com.geotimecapsule.app://oauthredirect');
  console.log('Browser-only logout, explicit confirmation and app redirect passed.');
  step = 'password reset';
  page = await start('recover');
  assert.equal(await page.locator('#kc-page-title').innerText(), 'Đặt lại mật khẩu');
  await page.locator('#username').fill(address);
  await page.locator('form [type=submit]').last().click();
  await page.goto(await mailLink('Đặt lại mật khẩu'));
  await setPassword(page, replacement);
  step = 'second PKCE';
  const token = await login(username, replacement);
  assert.equal((await request(token, '/v1/me')).id, profile.id);
  await assert.rejects(login(username, initial));
  console.log('Password reset via Mailpit passed. Old password rejected, same application identity.');
  step = 'web deletion login';
  page = await browser.newPage();
  page.setDefaultTimeout(20000);
  page.on('response', (response) => {
    if (response.status() >= 400) console.log('QA request failed', response.status(), new URL(response.url()).pathname);
  });
  page.on('pageerror', (error) => console.log('Browser error', error.name));
  await page.goto('http://localhost:18080/delete-account');
  await page.locator('#sign-in').click();
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(replacement);
  await page.locator('#kc-login').click();
  step = 'web confirmation';
  await page.locator('#confirm').waitFor();
  assert.ok((await page.locator('#status').innerText()).endsWith('@' + username));
  assert.ok(await page.locator('#delete').isDisabled());
  assert.equal((await request(token, '/v1/me')).id, profile.id);
  await page.locator('#confirm').check();
  // Drop the response after the server commits. A successful response clears
  // the receipt immediately, so only a lost response needs reload recovery.
  await page.route('**/v1/account/deletion', async (route) => {
    const accepted = await route.fetch();
    assert.equal(accepted.status(), 202);
    await route.abort('failed');
  });
  step = 'submit web deletion';
  await page.locator('#delete').click();
  await page.locator('#status').filter({ hasText: 'Chưa xác nhận' }).waitFor();
  assert.equal((await request(token, '/v1/me', undefined, 403)).error, 'account_deleted');
  step = 'recovery on refresh';
  await page.reload();
  await page.locator('#deletion').waitFor({ state: 'hidden' });
  assert.ok(await eraseIdentity(user.id, true));
  console.log('Web PKCE, explicit confirmation and receipt recovery after reload passed.');
} catch (e) {
  console.log('Browser state', await page?.evaluate(() => [document.querySelector('#status')?.textContent?.split('@')[0], document.querySelector('#delete')?.disabled, !!sessionStorage.getItem('account-delete-receipt')]).catch(() => ''));
  console.error(String(e.name), String(e.message).split('\n')[0].replace(/http\S+/g, '[url]').slice(0,80), await page?.title().catch(() => ''));
  console.error('Lab browser failed at ' + step, await page?.locator('input,button').evaluateAll((list) => list.map((el) => el.id || el.type)).catch(() => []));
  process.exitCode = 1;
} finally {
  await browser.close();
}
