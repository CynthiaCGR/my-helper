/* ==========================================================================
   myhelper.js — what happens when an SMS reaches the user's phone
   UML link: activity diagram (Figure 12.2) and state machine (Figure 12.5):
     Send SMS → Reads SMS → Verify Password → Checks Requirement
              → Fulfil Requirement → Send Requested Details
   Error paths: SMS not delivered (Error), Password error, Requirement error.

   SIMULATION: no real SMS is sent or received and no real phone is controlled.
   ========================================================================== */
'use strict';

// The four requirements from the case (use case diagram note, Figure 12.1),
// using the command words from the interview (FR-03 to FR-06).
const COMMANDS = [
  { code: 'LOCATE', syntax: 'LOCATE', example: 'LOCATE', requirement: 'Fetch location',
    description: 'Replies with the phone\'s live location. If the phone is off, replies with its last known location and when it was saved.' },
  { code: 'SOUND ON', syntax: 'SOUND ON', example: 'SOUND ON', requirement: 'Change sound (silent → normal)',
    description: 'Takes the phone off silent so it rings when you call it.' },
  { code: 'LOCK', syntax: 'LOCK', example: 'LOCK', requirement: 'Lock phone',
    description: 'Locks the screen. The phone\'s existing PIN is needed to unlock it.' },
  { code: 'CONTACT', syntax: 'CONTACT <name>', example: 'CONTACT Taylor', requirement: 'Fetch contact details',
    description: 'Replies with the number of a saved contact. Up to 3 matches are returned.' }
];

// Interview SR-02: the reply must not reveal whether the password was right.
// The same message is used for a wrong password and for an invalid command.
const GENERIC_REPLY = 'MyHelper: Invalid details. Check your password and command, then try again.';

const MyHelper = {
  /* ---- Daily limit (10 requests per owner per day) ------------------- */
  usage(phone) {
    const today = localDateKey();
    const entry = Database.data.usage[phone];
    if (!entry || entry.date !== today) return { date: today, count: 0 };
    return entry;
  },

  remainingToday(phone) {
    return Math.max(0, DAILY_LIMIT - this.usage(phone).count);
  },

  countRequest(phone) {
    const entry = this.usage(phone);
    Database.data.usage[phone] = { date: entry.date, count: entry.count + 1 };
  },

  resetToday(phone) {
    delete Database.data.usage[phone];
    return Database.save();
  },

  /* ---- Main flow ------------------------------------------------------ */
  async handleSMS({ from, to, text }) {
    const trace = [];
    const step = (id, status, detail) => trace.push({ id, status, detail });
    const result = { delivered: false, trace, reply: null, action: null };
    const sender = onlyDigits(from);
    const recipient = onlyDigits(to);
    const body = String(text || '').trim();

    // 1. Send SMS — the "Error" use case covers a message that cannot be sent.
    if (sender.length < 7 || sender.length > 15) {
      step('send', 'error', 'Enter the number of the phone you are texting from (7–15 digits).');
      return result;
    }
    if (!body) {
      step('send', 'error', 'The message is empty. Type your password and a command.');
      return result;
    }
    const record = Database.findUser(recipient);
    if (!record) {
      step('send', 'error', `Not delivered: no My Helper phone is registered to ${formatPhone(recipient) || 'that number'}. Check the number and resend.`);
      return result;
    }
    if (record.role === 'owner' && record.status === 'suspended') {
      step('send', 'error', 'My Helper is not active for this phone.');
      return result;
    }
    const user = new User(record);
    const device = new Device(user.phone);
    if (!device.state.permissions.smsReceiver) {
      step('send', 'error', 'The SMS receiver permission is turned off for this phone.');
      return result;
    }
    result.delivered = true;
    step('send', 'done', `Delivered to ${formatPhone(user.phone)}.`);

    // 2. Reads SMS — the password is masked before the message is stored.
    const parsed = Validator.parseSMS(body);
    const incoming = device.receiveSMS(sender, maskPassword(parsed));
    step('read', 'done', device.state.powered
      ? 'My Helper read the SMS on the phone.'
      : 'The phone is off, so the My Helper service read the SMS using saved data.');

    const finish = (status, replyText, resultCode) => {
      incoming.result = resultCode;
      result.reply = device.sendRequestedDetails(sender, replyText, resultCode);
      step('reply', status, `Reply SMS sent to ${formatPhone(sender)}.`);
      Database.save();
      return result;
    };

    // 3. Verify Password → Password error (logged for FR-07).
    if (!(await Validator.validateSMS(user, parsed))) {
      Database.data.failedAttempts.push({ id: Database.newId('fail'), owner: user.phone, from: sender, at: new Date().toISOString() });
      step('verify', 'error', 'Password did not match. Attempt logged. The reply does not say which part was wrong.');
      return finish('done', GENERIC_REPLY, 'failed-password');
    }
    step('verify', 'done', 'Password matches.');

    // 4. Checks Requirement → daily limit, then Requirement error.
    if (this.remainingToday(user.phone) === 0) {
      step('check', 'error', `Daily limit reached (${DAILY_LIMIT} requests a day).`);
      return finish('done', `MyHelper: You have used all ${DAILY_LIMIT} requests for today. Try again tomorrow.`, 'limit');
    }
    this.countRequest(user.phone);
    const requirement = Validator.validateRequirement(parsed);
    if (!requirement.ok) {
      step('check', 'error', `"${parsed.commandText || '(no command)'}" is not a valid requirement.`);
      return finish('done', GENERIC_REPLY, 'invalid-command');
    }
    step('check', 'done', `Valid requirement: ${requirement.code}.`);

    // 5. Fulfil Requirement.
    const outcome = this.fulfil(device, requirement);
    result.action = outcome.action || null;
    step('fulfil', outcome.completed ? 'done' : 'error', outcome.summary);

    // 6. Send Requested Details (BR-03: a valid request never fails silently).
    return finish('done', outcome.reply, outcome.completed ? 'completed' : 'not-completed');
  },

  fulfil(device, requirement) {
    const state = device.state;
    const offReply = what => ({
      completed: false,
      summary: `Phone is off, so ${what} could not run.`,
      reply: `MyHelper ${requirement.code}: Could not complete. Your phone is off or has no signal.`
    });

    switch (requirement.code) {
      case 'LOCATE': {
        if (!state.permissions.location) {
          return {
            completed: false,
            summary: 'Location permission is turned off.',
            reply: 'MyHelper LOCATE: Could not complete. Enable Location permission in Account > Setup & permissions.'
          };
        }
        if (state.powered) {
          const live = device.accessLocation();
          addLocationHistory(device.phone, live, 'Live GPS');
          return {
            completed: true,
            summary: `Live location: ${live.label}.`,
            reply: `MyHelper LOCATE: Live location: ${live.label} (${live.lat}, ${live.lng}). Map: ${mapLink(live)}`
          };
        }
        // BR-02: phone off → last known location, labelled with when it was saved.
        const last = state.lastKnown;
        if (!last) return { completed: false, summary: 'No saved location yet.', reply: 'MyHelper LOCATE: Could not complete. No location has been saved yet.' };
        addLocationHistory(device.phone, last, 'Last known');
        return {
          completed: true,
          summary: `Phone is off. Sent last known location (${last.label}).`,
          reply: `MyHelper LOCATE: Phone is off, live location unavailable. Last known: ${last.label} (${last.lat}, ${last.lng}) at ${formatTime(last.at)}. Map: ${mapLink(last)}`
        };
      }

      case 'SOUND ON': {
        if (!state.powered) return offReply('SOUND ON');
        if (state.sound === 'Normal') {
          return { completed: true, summary: 'Sound was already on.', reply: 'MyHelper SOUND ON: Sound is already on (Normal).', action: 'ring' };
        }
        const before = state.sound;
        device.modifySoundProfile('Normal');
        return {
          completed: true,
          summary: `Sound changed from ${before} to Normal.`,
          reply: `MyHelper SOUND ON: Sound changed from ${before} to Normal. Call your phone now to hear it ring.`,
          action: 'ring'
        };
      }

      case 'LOCK': {
        if (!state.powered) return offReply('LOCK');
        if (!state.permissions.deviceAdmin) {
          return {
            completed: false,
            summary: 'Device administration permission is turned off.',
            reply: 'MyHelper LOCK: Could not complete. Enable Device administration permission in Account > Setup & permissions.'
          };
        }
        if (state.locked) return { completed: true, summary: 'Phone was already locked.', reply: 'MyHelper LOCK: Your phone is already locked.' };
        device.lockMobile();
        return { completed: true, summary: 'Screen locked.', reply: 'MyHelper LOCK: Screen locked. Your existing PIN is needed to unlock it.', action: 'lock' };
      }

      case 'CONTACT': {
        // DR-04: contacts are read on the phone only (no copy on the server).
        if (!state.powered) return offReply('CONTACT');
        if (!state.permissions.readContacts) {
          return {
            completed: false,
            summary: 'Read-only contacts permission is turned off.',
            reply: 'MyHelper CONTACT: Could not complete. Enable Read-only contacts permission in Account > Setup & permissions.'
          };
        }
        const matches = device.fetchContactDetails(requirement.name);
        if (!matches.length) {
          return { completed: false, summary: `No contact matches "${requirement.name}".`, reply: `MyHelper CONTACT: Could not complete. No contact named "${requirement.name}" was found.` };
        }
        const shown = matches.slice(0, 3);
        const extra = matches.length > 3 ? ` (+${matches.length - 3} more, send a fuller name)` : '';
        return {
          completed: true,
          summary: `Found ${matches.length} matching contact${matches.length === 1 ? '' : 's'}.`,
          reply: 'MyHelper CONTACT: ' + shown.map(c => `${c.name}: ${formatPhone(c.phone)}`).join('; ') + extra
        };
      }
    }
    return { completed: false, summary: 'Unknown requirement.', reply: GENERIC_REPLY };
  }
};

/* ---- Helpers ---------------------------------------------------------- */
function maskPassword(parsed) {
  return parsed.commandText ? '•••••• ' + parsed.commandText : '••••••';
}

function mapLink(place) {
  return `https://maps.google.com/?q=${place.lat},${place.lng}`;
}

// DR-02: location history without duplicates (same place + same time is skipped).
function addLocationHistory(phone, place, source) {
  const exists = Database.data.locations.some(l => l.owner === phone && l.at === place.at && l.label === place.label);
  if (!exists) Database.data.locations.push({ owner: phone, label: place.label, lat: place.lat, lng: place.lng, at: place.at, source });
}