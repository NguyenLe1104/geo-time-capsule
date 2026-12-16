// Dedicated public PKCE client. Keep bearer tokens in this closure only.
(async function () {
  const form = document.querySelector('#deletion');
  const status = document.querySelector('#status');
  const login = document.querySelector('#sign-in');
  const submit = document.querySelector('#delete');
  const confirm = document.querySelector('#confirm');
  const issuer = form.dataset.issuer;
  const redirect = location.origin + '/delete-account';
  const oauth = issuer + '/protocol/openid-connect/';
  const client = 'capsule-web-deletion';
  const key = 'account-delete-pkce';
  const receiptKey = 'account-delete-receipt';
  const callback = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', '/delete-account');
  const encode = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
  const fail = () => {
    status.textContent = 'Chưa xác nhận được kết quả. Tải lại trang để kiểm tra hoặc liên hệ hỗ trợ.';
    submit.disabled = true;
    login.disabled = false;
  };
  function complete() {
    sessionStorage.removeItem(receiptKey);
    form.hidden = true;
    status.textContent = 'Đã nhận yêu cầu xóa. Tài khoản đã bị khóa. Máy chủ đang dọn dữ liệu liên quan.';
  }
  try {
    const previous = sessionStorage.getItem(receiptKey);
    if (previous) {
      const check = await fetch('/v1/account/deletion/receipt', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ receipt: previous }),
      });
      if (!check.ok) return fail();
      if ((await check.json()).confirmed === true) return complete();
    }
    login.onclick = async () => {
      login.disabled = true;
      try {
        const state = random(), verifier = random();
        const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        sessionStorage.setItem(key, JSON.stringify({ state, verifier }));
        location.assign(oauth + 'auth?' + new URLSearchParams({
          response_type: 'code', response_mode: 'fragment', client_id: client, redirect_uri: redirect,
          scope: 'openid profile', prompt: 'login', state, code_challenge_method: 'S256',
          code_challenge: encode(new Uint8Array(challenge)),
        }));
      } catch { fail(); }
    };
    if (!callback.has('code')) return;
    const auth = JSON.parse(sessionStorage.getItem(key) || 'null');
    sessionStorage.removeItem(key);
    if (!auth || auth.state !== callback.get('state') || (callback.has('iss') && callback.get('iss') !== issuer)) return fail();
    const token = await fetch(oauth + 'token', {
      method: 'POST', redirect: 'error',
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: client, redirect_uri: redirect,
        code: callback.get('code'), code_verifier: auth.verifier }),
    });
    if (!token.ok) return fail();
    const { access_token } = await token.json();
    if (!access_token) return fail();
    const headers = { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' };
    const me = await fetch('/v1/me', { headers, redirect: 'error' });
    if (!me.ok) return fail();
    const { username } = await me.json();
    if (typeof username !== 'string' || !username) return fail();
    status.textContent = 'Tài khoản đang chọn @' + username;
    document.querySelector('#confirmation').hidden = false;
    login.textContent = 'Đổi tài khoản';
    confirm.onchange = () => { submit.disabled = !confirm.checked; };
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (!confirm.checked || submit.disabled) return;
      submit.disabled = login.disabled = confirm.disabled = true;
      try {
        const receipt = crypto.randomUUID();
        sessionStorage.setItem(receiptKey, receipt);
        const result = await fetch('/v1/account/deletion', {
          method: 'POST', headers, redirect: 'error', body: JSON.stringify({ confirm: 'DELETE', receipt }),
        });
        if (result.status !== 202 || (await result.json()).status !== 'pending') return fail();
        complete();
      } catch { fail(); }
    };
  } catch { fail(); }
})();
