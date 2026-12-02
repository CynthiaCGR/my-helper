/* Account page — the "Modify details page" from the deployment diagram,
   Set Password (change), read-only contacts (DR-04) and account deletion (BR-04). */
'use strict';

App.ready.then(user => {
  if (!App.requireRole('owner')) return;

  const name = document.getElementById('acc-name');
  const email = document.getElementById('acc-email');
  const current = document.getElementById('pw-current');
  const newPw = document.getElementById('pw-new');
  const confirmPw = document.getElementById('pw-confirm');
  const strengthList = document.getElementById('strength-list');

  name.value = user.name;
  email.value = user.email;
  document.getElementById('acc-phone').value = formatPhone(user.phone);

  // Setup and permissions
  const device = new Device(user.phone);
  document.querySelectorAll('[data-permission]').forEach(input => {
    const permission = input.dataset.permission;
    input.checked = device.state.permissions[permission];
    input.addEventListener('change', () => {
      const previous = device.state.permissions[permission];
      device.state.permissions[permission] = input.checked;
      if (!Database.save()) {
        device.state.permissions[permission] = previous;
        input.checked = previous;
        showToast('Could not save this permission setting.', 'error');
        return;
      }
      const label = input.closest('.permission-row').querySelector('.permission-title').textContent;
      showToast(`${label} ${input.checked ? 'enabled' : 'disabled'}.`, 'info');
    });
  });

  // Contacts (read-only)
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

  App.confirmTwice(document.getElementById('delete-button'), 'Delete my account', 'Click again to permanently delete', () => {
    Database.deleteAccount(user.phone);
    Session.clear();
    Flash.set('Your account and activity data were deleted. Your phone and email cannot be registered again.', 'info');
    window.location.href = 'index.html';
  });
});