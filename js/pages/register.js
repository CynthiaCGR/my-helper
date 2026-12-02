/* Register page — use cases 1 (Login/Register) and 2 (Set Password).
   Step 1 collects name, phone and email; step 2 sets a strong password. */
'use strict';

App.ready.then(() => {
  const detailsForm = document.getElementById('details-form');
  const passwordForm = document.getElementById('password-form');
  const name = document.getElementById('reg-name');
  const phone = document.getElementById('reg-phone');
  const email = document.getElementById('reg-email');
  const password = document.getElementById('reg-password');
  const confirm = document.getElementById('reg-confirm');
  const ack = document.getElementById('reg-ack');
  const strengthList = document.getElementById('strength-list');

  function showStep(step) {
    detailsForm.hidden = step !== 1;
    passwordForm.hidden = step !== 2;
    document.getElementById('progress-1').className = step === 1 ? 'active' : 'complete';
    document.getElementById('progress-2').className = step === 2 ? 'active' : '';
    (step === 1 ? name : password).focus();
  }

  function renderStrength() {
    const { checks } = Validator.passwordStrength(password.value);
    strengthList.innerHTML = checks
      .map(check => `<li class="${check.ok ? 'ok' : ''}">${check.label}</li>`)
      .join('');
  }

  // Step 1 → validate details (Validate_Registration)
  detailsForm.addEventListener('submit', event => {
    event.preventDefault();
    const errors = Validator.validateRegistration({ name: name.value, phone: phone.value, email: email.value });
    setFieldError(name, errors.name);
    setFieldError(phone, errors.phone);
    setFieldError(email, errors.email);
    if (Object.keys(errors).length) {
      detailsForm.querySelector('[aria-invalid="true"]').focus();
      return;
    }
    showStep(2);
  });

  document.getElementById('back-button').addEventListener('click', () => showStep(1));
  password.addEventListener('input', () => { renderStrength(); setFieldError(password, ''); });
  confirm.addEventListener('input', () => setFieldError(confirm, ''));

  // Step 2 → weak password sends the user back to fix it (alternative flow)
  passwordForm.addEventListener('submit', async event => {
    event.preventDefault();
    setFieldError(ack, ack.checked ? '' : 'Please confirm you understand this.');
    if (!ack.checked) return;

    const result = await User.register(
      { name: name.value, phone: phone.value, email: email.value },
      password.value,
      confirm.value
    );
    if (!result.ok) {
      setFieldError(password, result.errors.password);
      setFieldError(confirm, result.errors.confirm);
      if (result.errors.name || result.errors.phone || result.errors.email) {
        showStep(1);
        setFieldError(name, result.errors.name);
        setFieldError(phone, result.errors.phone);
        setFieldError(email, result.errors.email);
      }
      return;
    }

    Session.set(result.user.phone);
    Flash.set('Account created. Your phone is protected by My Helper. Try sending a command.');
    window.location.href = 'simulator.html';
  });

  renderStrength();
});