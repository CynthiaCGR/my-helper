/* Account page — the "Modify details page" from the deployment diagram,
   Set Password (change), read-only contacts (DR-04) and account deletion (BR-04). */
'use strict';

App.ready.then(user => {
  if (!App.requireLogin()) return;

  const name = document.getElementById('acc-name');
  const email = document.getElementById('acc-email');
  const current = document.getElementById('pw-current');
  const newPw = document.getElementById('pw-new');
  const confirmPw = document.getElementById('pw-confirm');
  const strengthList = document.getElementById('strength-list');

  name.value = user.name;
  email.value = user.email;
  document.getElementById('acc-phone').value = formatPhone(user.phone);

  // Contacts (read-only)
  const device = new Device(user.phone);
  document.getElementById('contact-list').innerHTML = device.state.contacts
    .map(c => `<li><span>${escapeHtml(c.name)}</span><span class="muted">${formatPhone(c.phone)}</span></li>`)
    .join('');

  // Save details
  document.getElementById('details-form').addEventListener('submit', event => {
    event.preventDefault();
    const result = user.updateDetails(name.value, email.value);
    setFieldError(name, result.ok ? '' : result.errors.name);
    setFieldError(email, result.ok ? '' : result.errors.email);
    if (result.ok) {
      renderHeader(user);
      showToast('Details saved.');
    }
  });

  // Change password
  function renderStrength() {
    strengthList.innerHTML = Validator.passwordStrength(newPw.value).checks
      .map(c => `<li class="${c.ok ? 'ok' : ''}">${c.label}</li>`).join('');
  }
  newPw.addEventListener('input', renderStrength);
  renderStrength();

  document.getElementById('password-form').addEventListener('submit', async event => {
    event.preventDefault();
    [current, newPw, confirmPw].forEach(input => setFieldError(input, ''));
    const result = await user.changePassword(current.value, newPw.value, confirmPw.value);
    if (!result.ok) {
      const target = { current, new: newPw, confirm: confirmPw }[result.field];
      setFieldError(target, result.error);
      target.focus();
      return;
    }
    [current, newPw, confirmPw].forEach(input => { input.value = ''; });
    renderStrength();
    showToast('Password updated. Use your new password in texts.');
  });

  // Two-click confirmation for destructive actions (no pop-up dialogs).
  function confirmTwice(button, idleText, armedText, action) {
    let armed = false;
    let timer = null;
    button.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        button.textContent = armedText;
        button.classList.add('armed');
        timer = setTimeout(() => {
          armed = false;
          button.textContent = idleText;
          button.classList.remove('armed');
        }, 5000);
        return;
      }
      clearTimeout(timer);
      action();
    });
  }

  confirmTwice(document.getElementById('delete-button'), 'Delete my account', 'Click again to permanently delete', () => {
    Database.deleteAccount(user.phone);
    Session.clear();
    Flash.set('Your account and all of its data were deleted.', 'info');
    window.location.href = 'index.html';
  });

  confirmTwice(document.getElementById('reset-button'), 'Reset all sample data', 'Click again to reset everything', async () => {
    Database.resetAll();
    await ensureDemoData();
    Session.clear();
    Flash.set('Sample data restored. Log in with the sample account to continue.', 'info');
    window.location.href = 'login.html';
  });
});