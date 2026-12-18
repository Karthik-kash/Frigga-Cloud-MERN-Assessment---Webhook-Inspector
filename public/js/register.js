(async function () {
  'use strict';
  var $ = NW.$;
  await NW.start({ public: true });

  var params = new URLSearchParams(window.location.search);
  var invite = params.get('invite') || '';
  var form = $('register-form'), pw = $('reg-password');
  var alertBox = $('reg-alert'), alertText = $('reg-alert-text');

  // Joining through an invitation: the email is fixed and there is no new workspace to name.
  if (invite) {
    var org = $('reg-org');
    org.required = false;
    org.closest('label').hidden = true;
    var em = $('reg-email');
    em.value = params.get('email') || '';
    em.readOnly = true;
  }

  $('toggle-reg-pw').addEventListener('click', function () {
    var hidden = pw.type === 'password';
    pw.type = hidden ? 'text' : 'password';
    $('reg-eye').textContent = hidden ? 'visibility_off' : 'visibility';
    this.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
  });

  // Strength meter: 3 segments. Length is the main factor, variety adds to it.
  var BAR = 'h-[4px] flex-1 rounded-sm ';
  var EMPTY = 'bg-light-border dark:bg-dark-border';
  var LEVELS = [
    { label: 'Too short', cls: 'bg-light-danger dark:bg-dark-danger' },
    { label: 'Weak', cls: 'bg-light-danger dark:bg-dark-danger' },
    { label: 'Fair', cls: 'bg-light-warning dark:bg-dark-warning' },
    { label: 'Strong', cls: 'bg-light-success dark:bg-dark-success' },
  ];
  function strength(v) {
    if (!v) return 0;
    if (v.length < 10) return 0;
    var variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(function (r) { return r.test(v); }).length;
    if (v.length >= 16 && variety >= 3) return 3;
    if (v.length >= 12 && variety >= 2) return 2;
    return 1;
  }
  pw.addEventListener('input', function () {
    var s = strength(pw.value), lvl = LEVELS[s];
    for (var i = 1; i <= 3; i++) $('str-' + i).className = BAR + (pw.value && i <= Math.max(s, 1) ? lvl.cls : EMPTY);
    $('str-label').textContent = pw.value ? 'Strength: ' + lvl.label : 'Strength: —';
  });

  function showError(msg) { alertText.textContent = msg; alertBox.hidden = false; }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    alertBox.hidden = true;
    var name = $('reg-name').value.trim(), orgName = $('reg-org').value.trim(), email = $('reg-email').value.trim();
    if (!name || (!invite && !orgName) || !email || email.indexOf('@') === -1) return showError('Complete all fields with a valid email.');
    if (pw.value.length < 10) return showError('Password must be at least 10 characters.');
    if (!$('reg-terms').checked) return showError('Accept the Workspace Terms to continue.');

    var btn = $('reg-submit');
    btn.disabled = true;
    $('reg-spinner').hidden = false;
    $('reg-btn-text').textContent = 'Provisioning...';
    try {
      var body = { name: name, email: email, password: pw.value };
      if (invite) body.invite = invite; else body.org = orgName;
      var data = await NW.api('/auth/register', { method: 'POST', body: body });
      NW.setToken(data.token, true);
      window.location.href = '/dashboard.html';
    } catch (err) {
      showError(err.message);
      btn.disabled = false;
      $('reg-spinner').hidden = true;
      $('reg-btn-text').textContent = 'Create workspace';
    }
  });
})();
