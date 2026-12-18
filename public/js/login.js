(async function () {
  'use strict';
  var $ = NW.$;
  await NW.start({ public: true });

  // Already signed in? Go straight to the app.
  if (NW.token()) {
    try { await NW.api('/auth/me'); window.location.replace('/dashboard.html'); return; } catch (e) { /* stay on the form */ }
  }

  var form = $('login-form'), email = $('login-email'), pw = $('login-password');
  var emailErr = $('email-error'), pwErr = $('password-error');
  var alertBox = $('login-alert'), alertText = $('login-alert-text');
  var spinner = $('login-spinner'), btnText = $('login-btn-text'), submit = $('login-submit');

  $('toggle-password').addEventListener('click', function () {
    var hidden = pw.type === 'password';
    pw.type = hidden ? 'text' : 'password';
    $('eye-icon').textContent = hidden ? 'visibility_off' : 'visibility';
    this.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
  });

  $('forgot-btn').addEventListener('click', function () { $('reset-panel').hidden = !$('reset-panel').hidden; });

  $('send-reset-btn').addEventListener('click', async function () {
    emailErr.hidden = true;
    if (!email.value.trim() || email.value.indexOf('@') === -1) { emailErr.hidden = false; email.focus(); return; }
    try {
      var res = await NW.api('/auth/forgot', { method: 'POST', body: { email: email.value.trim() } });
      $('reset-sent').textContent = res.message;
    } catch (e) {
      $('reset-sent').textContent = e.message;
    }
    $('reset-sent').hidden = false;
  });

  function busy(on) {
    submit.disabled = on;
    spinner.hidden = !on;
    btnText.textContent = on ? 'Signing in...' : 'Sign in to workspace';
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    emailErr.hidden = pwErr.hidden = alertBox.hidden = true;
    var valid = true;
    if (!email.value.trim() || email.value.indexOf('@') === -1) { emailErr.hidden = false; valid = false; }
    if (!pw.value) { pwErr.textContent = 'Enter your password'; pwErr.hidden = false; valid = false; }
    if (!valid) return;

    busy(true);
    try {
      var data = await NW.api('/auth/login', { method: 'POST', body: { email: email.value.trim(), password: pw.value, remember: $('remember-me').checked } });
      NW.setToken(data.token, $('remember-me').checked);
      window.location.href = '/dashboard.html';
    } catch (err) {
      alertText.textContent = err.message;
      alertBox.hidden = false;
      busy(false);
    }
  });
})();
