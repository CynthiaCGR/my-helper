/* Login page — sequence diagram steps 1–4:
   enter login details → validate → "login successful" or "enter correct details". */
'use strict';

App.ready.then(user => {
  const form = document.getElementById('login-form');
  const idInput = document.getElementById('login-id');
  const passwordInput = document.getElementById('login-password');
  const roleInput = document.getElementById('login-role');
  const alertBox = document.getElementById('login-alert');

  if (user) {
    document.getElementById('already-in').hidden = false;
    const role = user.role === 'admin' ? 'Administrator' : 'Owner';
    document.getElementById('already-text').textContent = `Signed in as ${user.name} (${role}, ${formatPhone(user.phone)}). Log out from the menu to switch accounts.`;
    form.hidden = true;
  }

  function fillSampleAccount(account, role) {
    if (user) return showToast('You are already logged in.', 'info');
    roleInput.value = role;
    idInput.value = account.email;
    passwordInput.value = account.password;
    form.querySelector('button[type="submit"]').focus();
  }

  document.getElementById('fill-demo').addEventListener('click', () => fillSampleAccount(DEMO_ACCOUNT, 'owner'));
  document.getElementById('fill-admin').addEventListener('click', () => fillSampleAccount(DEMO_ADMIN, 'admin'));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    alertBox.textContent = '';
    setFieldError(idInput, idInput.value.trim() ? '' : 'Enter your phone number or email.');
    setFieldError(passwordInput, passwordInput.value ? '' : 'Enter your password.');
    if (!idInput.value.trim() || !passwordInput.value) return;

    const result = await User.login(idInput.value, passwordInput.value, roleInput.value);
    if (!result.ok) {
      alertBox.textContent = result.error;
      passwordInput.value = '';
      passwordInput.focus();
      return;
    }

    Session.set(result.user.phone);
    Flash.set(`Login successful. Welcome, ${result.user.name}.`);
    const next = new URLSearchParams(window.location.search).get('next');
    const allowed = ['simulator.html', 'history.html', 'account.html'];
    window.location.href = allowed.includes(next) ? next : 'simulator.html';
  });
});