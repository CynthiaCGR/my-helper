/* Simulator page — use cases 3–10 (Send SMS, Read SMS, Verify Password,
   Checks Requirement, Fulfil Requirement, Requirement Error, Error,
   Send Requested Details). The flow itself lives in js/myhelper.js. */
'use strict';

App.ready.then(user => {
  if (!App.requireRole('owner')) return;

  const form = document.getElementById('sms-form');
  const fromInput = document.getElementById('sms-from');
  const toInput = document.getElementById('sms-to');
  const textInput = document.getElementById('sms-text');
  const sendButton = document.getElementById('send-button');
  const threadBox = document.getElementById('thread');
  const traceBox = document.getElementById('trace');
  const phoneBox = document.getElementById('phone');
  const unlockForm = document.getElementById('unlock-form');
  const pinInput = document.getElementById('unlock-pin');

  let device = new Device(user.phone);
  const undelivered = [];       // "Not delivered" messages (kept on this page only)
  const freshIds = new Set();   // messages to animate

  fromInput.value = formatPhone(DEMO_SENDER);
  toInput.value = formatPhone(user.phone);
  document.getElementById('password-hint').textContent = user.phone === DEMO_ACCOUNT.phone
    ? `Sample account password: ${DEMO_ACCOUNT.password}  ·  Commands are not case-sensitive.`
    : 'Use the password you set when you registered. Commands are not case-sensitive.';

  /* ---- Quick command buttons: keep the typed password, swap the command */
  document.querySelectorAll('[data-command]').forEach(button => {
    button.addEventListener('click', () => {
      const password = textInput.value.trim().split(/\s+/)[0] || '';
      textInput.value = password ? `${password} ${button.dataset.command}` : ` ${button.dataset.command}`;
      textInput.focus();
      if (!password) textInput.setSelectionRange(0, 0); // cursor ready for the password
      setFieldError(textInput, '');
    });
  });

  /* ---- Sending ----------------------------------------------------- */
  form.addEventListener('submit', async event => {
    event.preventDefault();
    setFieldError(fromInput, '');
    setFieldError(toInput, '');
    setFieldError(textInput, '');

    sendButton.disabled = true;
    const text = textInput.value;
    const result = await MyHelper.handleSMS({ from: fromInput.value, to: toInput.value, text });
    sendButton.disabled = false;

    renderTrace(result.trace);

    if (!result.delivered) {
      const problem = result.trace[0].detail;
      if (onlyDigits(fromInput.value).length < 7 || onlyDigits(fromInput.value).length > 15) setFieldError(fromInput, problem);
      else if (!text.trim()) setFieldError(textInput, problem);
      else {
        // Error use case: the SMS could not be sent; the user can resend.
        setFieldError(toInput, 'No My Helper phone is registered to this number.');
        const parsed = Validator.parseSMS(text);
        undelivered.push({ id: Database.newId('local'), from: onlyDigits(fromInput.value), text: maskPassword(parsed), raw: text, at: new Date().toISOString() });
        freshIds.add(undelivered[undelivered.length - 1].id);
        renderThread();
      }
      return;
    }

    if (onlyDigits(toInput.value) !== user.phone) {
      showToast('Delivered to another registered account. Log in as that account to see it.', 'info');
    }

    textInput.value = '';
    freshIds.add(result.reply.id);
    const incoming = Database.data.messages[Database.data.messages.length - 2];
    if (incoming) freshIds.add(incoming.id);

    refreshAll();
    if (result.action === 'ring') ringPhone();
  });

  /* ---- Device controls --------------------------------------------- */
  document.getElementById('power-button').addEventListener('click', () => {
    device.setPower(!device.state.powered);
    Database.save();
    showToast(device.state.powered ? 'Phone turned on.' : 'Phone turned off. LOCATE will now return the last known location.', 'info');
    renderDevice();
  });

  document.getElementById('move-button').addEventListener('click', () => {
    const place = device.movePhone();
    Database.save();
    showToast(device.state.powered
      ? `Phone moved to ${place.label}. Its location was saved.`
      : `Phone moved to ${place.label} while off, so the saved location did not update.`, 'info');
    renderDevice();
  });

  document.getElementById('silent-button').addEventListener('click', () => {
    device.modifySoundProfile('Silent');
    Database.save();
    renderDevice();
  });

  unlockForm.addEventListener('submit', event => {
    event.preventDefault();
    if (device.unlock(pinInput.value)) {
      Database.save();
      pinInput.value = '';
      setFieldError(pinInput, '');
      showToast('Phone unlocked.');
      renderDevice();
    } else {
      setFieldError(pinInput, 'Incorrect PIN. Try again.');
      pinInput.select();
    }
  });

  /* ---- Rendering ---------------------------------------------------- */
  function renderUsage() {
    const left = MyHelper.remainingToday(user.phone);
    const dots = Array.from({ length: DAILY_LIMIT }, (_, i) => `<span class="${i < DAILY_LIMIT - left ? 'used' : ''}"></span>`).join('');
    document.getElementById('usage').innerHTML = `
      <span><strong>${left} of ${DAILY_LIMIT}</strong> requests left today <span class="usage-dots" aria-hidden="true">${dots}</span></span>
      <button type="button" class="link-button" id="reset-usage">Reset today's count (demo)</button>`;
    document.getElementById('reset-usage').addEventListener('click', () => {
      MyHelper.resetToday(user.phone);
      renderUsage();
      showToast('Daily request count reset for testing.', 'info');
    });
  }

  function renderThread() {
    const sender = onlyDigits(fromInput.value);
    document.getElementById('thread-caption').textContent = sender.length >= 7
      ? `Messages between ${formatPhone(sender)} and My Helper. Passwords are hidden.`
      : 'Enter the number you are texting from to see the conversation.';

    const saved = Database.messagesFor(user.phone).filter(m =>
      (m.direction === 'in' && m.from === sender) || (m.direction === 'out' && m.to === sender)
    );
    const local = undelivered.filter(m => m.from === sender).map(m => ({ ...m, direction: 'failed' }));
    const all = saved.concat(local).sort((a, b) => a.at.localeCompare(b.at));

    if (!all.length) {
      threadBox.innerHTML = '<p class="empty">Your conversation starts here.</p>';
      return;
    }
    threadBox.innerHTML = all.map(m => {
      const cls = m.direction === 'in' ? 'sent' : m.direction === 'out' ? 'received' : 'failed';
      const meta = m.direction === 'out' ? 'My Helper' : 'You';
      const extra = m.direction === 'failed'
        ? `<br><strong>Not delivered.</strong> <button type="button" class="link-button" data-resend="${m.id}">Fix the number and resend</button>`
        : '';
      return `<div class="bubble ${cls}${freshIds.has(m.id) ? ' new' : ''}"><small>${meta} · ${formatTime(m.at)}</small>${escapeHtml(m.text)}${extra}</div>`;
    }).join('');
    threadBox.scrollTop = threadBox.scrollHeight;
    freshIds.clear();

    threadBox.querySelectorAll('[data-resend]').forEach(button => {
      button.addEventListener('click', () => {
        const message = undelivered.find(m => m.id === button.dataset.resend);
        if (message) textInput.value = message.raw;
        toInput.value = formatPhone(user.phone);
        setFieldError(toInput, '');
        toInput.focus();
        showToast('Message restored. Check the number, then press Send.', 'info');
      });
    });
  }

  function renderTrace(trace) {
    const caption = document.getElementById('trace-caption');
    if (!trace || !trace.length) {
      caption.textContent = 'Send a message to see each step.';
      traceBox.innerHTML = MyHelper.STEPS.map(s => `<li><span class="marker"></span><span class="step-label">${s.label}</span></li>`).join('');
      return;
    }
    caption.textContent = 'Each step follows the activity diagram (Figure 12.2).';
    traceBox.innerHTML = MyHelper.STEPS.map(s => {
      const entry = trace.find(t => t.id === s.id);
      const status = entry ? entry.status : 'skipped';
      const mark = status === 'done' ? '✓' : status === 'error' ? '!' : '';
      const detail = entry ? entry.detail : 'Skipped';
      return `<li class="${status}"><span class="marker" aria-hidden="true">${mark}</span>
        <span class="step-label">${s.label}</span>
        <span class="step-detail"><span class="visually-hidden">${status}: </span>${escapeHtml(detail)}</span></li>`;
    }).join('');
  }

  function renderDevice() {
    const s = device.state;
    const place = device.currentPlace();
    const ringing = phoneBox.classList.contains('ringing');

    phoneBox.classList.toggle('off', !s.powered);
    phoneBox.classList.toggle('locked', s.powered && s.locked);

    let icon = '🔕', title = 'On silent', sub = `At ${place.label}`;
    if (!s.powered) { icon = '⏻'; title = 'Powered off'; sub = 'Live commands cannot reach it'; }
    else if (ringing) { icon = '🔔'; title = 'Ringing…'; }
    else if (s.locked) { icon = '🔒'; title = 'Screen locked'; sub = 'Locked by My Helper'; }
    else if (s.sound === 'Normal') { icon = '🔊'; title = 'Sound is on'; }

    document.getElementById('phone-icon').textContent = icon;
    document.getElementById('phone-title').textContent = title;
    document.getElementById('phone-sub').textContent = sub;
    document.getElementById('chip-sound').textContent = s.sound;
    document.getElementById('chip-lock').textContent = s.locked ? 'Locked' : 'Unlocked';
    document.getElementById('power-pill').textContent = s.powered ? 'Reachable' : 'Off / no signal';
    document.getElementById('power-pill').className = 'pill ' + (s.powered ? '' : 'pill-warn');

    const last = s.lastKnown;
    const rows = [
      ['Power', s.powered ? 'On' : 'Off'],
      ['Sound profile', s.sound],
      ['Screen', s.locked ? 'Locked' : 'Unlocked'],
      ['Where it really is', place.label],
      ['Last saved location', last ? `${last.label} · ${formatTime(last.at)}` : 'None yet'],
      ['Contacts on phone', String(s.contacts.length)]
    ];
    document.getElementById('status-list').innerHTML = rows
      .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('');

    unlockForm.hidden = !(s.powered && s.locked);
    document.getElementById('power-button').textContent = s.powered ? 'Turn phone off' : 'Turn phone on';
    document.getElementById('silent-button').disabled = !s.powered || s.sound === 'Silent';
  }

  function refreshAll() {
    renderUsage();
    renderThread();
    renderDevice();
  }

  function ringPhone() {
    phoneBox.classList.add('ringing');
    renderDevice();
    playRingtone();
    setTimeout(() => { phoneBox.classList.remove('ringing'); renderDevice(); }, 2400);
  }

  // A short, quiet ringtone using the Web Audio API (no sound files needed).
  function playRingtone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [0, 0.35, 0.7].forEach(offset => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.3);
      });
      setTimeout(() => ctx.close(), 1500);
    } catch (error) { /* sound is optional */ }
  }

  function updateClock() {
    document.getElementById('phone-time').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  fromInput.addEventListener('input', renderThread);

  // Keep in sync if the data changes in another tab.
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY) return;
    Database.load();
    device = new Device(user.phone);
    refreshAll();
  });

  updateClock();
  setInterval(updateClock, 30000);
  renderTrace(null);
  refreshAll();
});