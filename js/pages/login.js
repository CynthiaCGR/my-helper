/* Login page — sequence diagram steps 1–4:
   enter login details → validate → "login successful" or "enter correct details". */
'use strict';

App.ready.then(user => {
  const form = document.getElementById('login-form');
  const idInput = document.getElementById('login-id');
  const passwordInput = document.getElementById('login-password');
  const roleInput = document.getElementById('login-role');
  const alertBox = document.getElementById('login-alert');
  const requestedRole = new URLSearchParams(window.location.search).get('role');
  const selectedRole = requestedRole === 'user' ? 'owner' : requestedRole;
  if (['owner', 'admin'].includes(selectedRole)) roleInput.value = selectedRole;

  if (user) {
    document.getElementById('already-in').hidden = false;
    document.getElementById('already-text').textContent = `Signed in as ${user.name} (${formatRole(user.role)}, ${formatPhone(user.phone)}). Log out from the menu to switch accounts.`;
    form.hidden = true;
  }

  function fillSampleAccount(account, role) {
    if (user) return showToast('You are already logged in.', 'info');
    roleInput.value = role;
    idInput.value = account.email;
    passwordInput.value = account.password;
    alertBox.textContent = '';
    setFieldError(idInput, '');
    setFieldError(passwordInput, '');
    form.querySelector('button[type="submit"]').focus();
  }

  document.getElementById('fill-demo').addEventListener('click', () => {
    if (user) return showToast('You are already logged in.', 'info');
    const owner = Database.findUser(DEMO_OWNER_ACCOUNT.phone) || Database.findUser(DEMO_OWNER_ACCOUNT.email);
    if (!owner) {
      alertBox.textContent = 'Registration needed: Jordan Demo is not registered yet. Use Register sample Owner to register first.';
      return;
    }
    fillSampleAccount({ email: owner.email, password: DEMO_OWNER_ACCOUNT.password }, 'owner');
  });
  document.getElementById('fill-admin').addEventListener('click', () => fillSampleAccount(DEMO_ADMIN, 'admin'));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    alertBox.textContent = '';
    setFieldError(idInput, idInput.value.trim() ? '' : 'Enter your phone number or email.');
    setFieldError(passwordInput, passwordInput.value ? '' : 'Enter your password.');
    if (!idInput.value.trim() || !passwordInput.value) return;

    const result = await User.login(idInput.value, passwordInput.value, roleInput.value);
    if (!result.ok) {
      if (result.code === 'registration-required') {
        alertBox.append(document.createTextNode(result.error + ' '));
        const link = document.createElement('a');
        link.href = 'register.html';
        link.textContent = 'Register here';
        alertBox.append(link);
      } else {
        alertBox.textContent = result.error;
      }
      passwordInput.value = '';
      passwordInput.focus();
      return;
    }

    Session.set(result.user.phone);
    Flash.set(`Login successful. Welcome, ${result.user.name}.`);
    const next = new URLSearchParams(window.location.search).get('next');
    const allowed = result.user.role === 'admin'
      ? ['admin.html']
      : ['simulator.html', 'history.html', 'account.html'];
    const fallback = result.user.role === 'admin' ? 'admin.html' : 'simulator.html';
    window.location.href = allowed.includes(next) ? next : fallback;
  });
});