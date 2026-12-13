const inviteCode = location.hash.slice(1).toLowerCase();
const codePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

if (codePattern.test(inviteCode)) {
  document.getElementById('missing').hidden = true;
  document.getElementById('invitation').hidden = false;
  document.getElementById('open-app').href = 'com.geotimecapsule.app://invite?code=' + inviteCode;
  document.getElementById('code').textContent = inviteCode;
  const button = document.getElementById('copy-code');
  if (navigator.clipboard) {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const status = document.getElementById('copied');
      try {
        await navigator.clipboard.writeText(inviteCode);
        status.textContent = 'Đã sao chép mã.';
      } catch {
        status.textContent = 'Chạm giữ mã để sao chép.';
      }
    });
  }
}
