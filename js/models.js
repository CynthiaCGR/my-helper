/* ==========================================================================
   models.js — the main classes from the UML class diagram (Figure 12.6)
     User      → Register(), Login(), SendSMS(), ShowReceivedSMS()
     Device    → StoreSMS(), ReceiveSMS(), Fetch_Contact_Details(),
                 Modify_sound_profile(), Access_location(), Lock_Mobile(),
                 Send_Requested_Details()
     Validator → the "Validate Association Class":
                 Validate_Registration(), Validate_SMS(), Validate_Requirement()
   ========================================================================== */
'use strict';

/* Passwords are never stored as plain text. They are hashed with SHA-256
   (salted with the phone number). This is a classroom simulation, not
   production-grade security. */
async function hashPassword(password, salt) {
  const text = salt + ':' + password;
  if (window.crypto && window.crypto.subtle) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback for browsers without Web Crypto (e.g. some file:// contexts).
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return 'basic-' + (hash >>> 0).toString(16);
}

/* ------------------------------------------------------------------ User */
class User {
  constructor(record) {
    this.name = record.name;
    this.phone = record.phone;
    this.email = record.email;
    this.role = record.role || 'owner';
    this.status = record.status || 'active';
    this.passwordHash = record.passwordHash;
    this.createdAt = record.createdAt;
  }

  // Use cases 1 + 2 (Login/Register and Set Password).
  static async register(details, password, confirmPassword) {
    const errors = Validator.validateRegistration(details);
    const strength = Validator.passwordStrength(password);
    if (!strength.ok) errors.password = 'Password needs ' + strength.missing.join(', ') + '.';
    else if (password !== confirmPassword) errors.confirm = 'Passwords do not match.';
    if (Object.keys(errors).length) return { ok: false, errors };

    const phone = onlyDigits(details.phone);
    const record = {
      name: details.name.trim(),
      phone,
      email: details.email.trim().toLowerCase(),
      role: 'owner',
      status: 'active',
      passwordHash: await hashPassword(password, phone),
      createdAt: new Date().toISOString()
    };
    Database.data.users.push(record);
    Database.data.devices[phone] = Device.createState();
    Database.save();
    return { ok: true, user: new User(record) };
  }

  // Sequence diagram steps 1–4: enter details → validate → success / "enter correct details".
  static async login(identifier, password, expectedRole) {
    const record = Database.findUser(identifier);
    const generic = 'Those details do not match an account. Enter correct details and try again.';
    if (!record) return {
      ok: false,
      error: expectedRole === 'owner' ? 'Registration needed: no account found. Register your phone first.' : generic,
      code: expectedRole === 'owner' ? 'registration-required' : 'invalid-credentials'
    };
    if (await hashPassword(password, record.phone) !== record.passwordHash) return { ok: false, error: generic };
    const accountRole = record.role || 'owner';
    if (expectedRole && accountRole !== expectedRole) {
      const label = accountRole === 'admin' ? 'Administrator' : 'Owner';
      return { ok: false, error: `This is an ${label} account. Choose ${label} as the account type.` };
    }
    if (accountRole === 'owner' && record.status === 'suspended') {
      return { ok: false, error: 'This account is suspended. Contact the administrator.' };
    }
    return { ok: true, user: new User(record) };
  }

  async checkPassword(password) {
    return (await hashPassword(password, this.phone)) === this.passwordHash;
  }

  async changePassword(currentPassword, newPassword, confirmPassword) {
    if (!(await this.checkPassword(currentPassword))) return { ok: false, field: 'current', error: 'Current password is incorrect.' };
    const strength = Validator.passwordStrength(newPassword);
    if (!strength.ok) return { ok: false, field: 'new', error: 'New password needs ' + strength.missing.join(', ') + '.' };
    if (newPassword !== confirmPassword) return { ok: false, field: 'confirm', error: 'Passwords do not match.' };
    const record = Database.findUser(this.phone);
    record.passwordHash = this.passwordHash = await hashPassword(newPassword, this.phone);
    Database.save();
    return { ok: true };
  }

  updateDetails(name, email) {
    const errors = {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanName.length < 2) errors.name = 'Enter your name (at least 2 characters).';
    if (!Validator.isEmail(cleanEmail)) errors.email = 'Enter a valid email address.';
    else {
      const owner = Database.findUser(cleanEmail);
      if (owner && owner.phone !== this.phone) errors.email = 'Another account already uses this email.';
    }
    if (Object.keys(errors).length) return { ok: false, errors };
    const record = Database.findUser(this.phone);
    record.name = this.name = cleanName;
    record.email = this.email = cleanEmail;
    Database.save();
    return { ok: true };
  }

  // Use case 3: Send SMS (from any other phone to the user's own number).
  sendSMS(fromNumber, text) {
    return MyHelper.handleSMS({ from: fromNumber, to: this.phone, text });
  }

  showReceivedSMS() {
    return Database.messagesFor(this.phone);
  }
}

/* ---------------------------------------------------------------- Device */
const DEFAULT_DEVICE_PERMISSIONS = {
  smsReceiver: true,
  location: true,
  readContacts: true,
  deviceAdmin: true
};

class Device {
  constructor(phone) {
    this.phone = phone;
    if (!Database.data.devices[phone]) Database.data.devices[phone] = Device.createState();
    this.state = Database.data.devices[phone];
    if (!this.state.permissions || typeof this.state.permissions !== 'object' || Array.isArray(this.state.permissions)) {
      this.state.permissions = {};
    }
    Object.entries(DEFAULT_DEVICE_PERMISSIONS).forEach(([permission, enabled]) => {
      if (typeof this.state.permissions[permission] !== 'boolean') this.state.permissions[permission] = enabled;
    });
  }

  static createState() {
    const place = SAMPLE_PLACES[0];
    return {
      powered: true,
      sound: 'Silent',          // the case's problem: the phone is on silent
      locked: false,
      placeIndex: 0,
      // DR-03: the last known location is always saved while the phone is on.
      lastKnown: { label: place.label, lat: place.lat, lng: place.lng, at: new Date().toISOString() },
      contacts: SAMPLE_CONTACTS.map(c => ({ ...c })),
      permissions: { ...DEFAULT_DEVICE_PERMISSIONS }
    };
  }

  currentPlace() {
    return SAMPLE_PLACES[this.state.placeIndex % SAMPLE_PLACES.length];
  }

  // StoreSMS / ReceiveSMS: save a message in the SMS history.
  storeSMS(message) {
    const record = { id: Database.newId('sms'), owner: this.phone, at: new Date().toISOString(), ...message };
    Database.data.messages.push(record);
    return record;
  }

  receiveSMS(from, text) {
    return this.storeSMS({ direction: 'in', from, to: this.phone, text, result: 'received' });
  }

  // Send_Requested_Details: the reply SMS that goes back to the sender.
  sendRequestedDetails(to, text, result) {
    return this.storeSMS({ direction: 'out', from: this.phone, to, text, result });
  }

  // Fetch_Contact_Details: case-insensitive, returns every match (caller limits to 3).
  fetchContactDetails(name) {
    const query = String(name || '').trim().toLowerCase();
    if (!query) return [];
    return this.state.contacts.filter(contact => {
      const full = contact.name.toLowerCase();
      return full === query || full.includes(query) || full.split(/\s+/).some(part => part.startsWith(query));
    }).sort((a, b) => Number(b.name.toLowerCase() === query) - Number(a.name.toLowerCase() === query));
  }

  modifySoundProfile(profile) {
    this.state.sound = profile;
  }

  // Access_location: live GPS position (only possible while the phone is on).
  accessLocation() {
    const place = this.currentPlace();
    const reading = { label: place.label, lat: place.lat, lng: place.lng, at: new Date().toISOString() };
    this.state.lastKnown = reading;
    return reading;
  }

  lockMobile() {
    this.state.locked = true;
  }

  unlock(pin) {
    if (String(pin).trim() !== DEVICE_PIN) return false;
    this.state.locked = false;
    return true;
  }

  /* Demo controls (scenario testing only) */
  setPower(on) {
    this.state.powered = Boolean(on);
  }

  movePhone() {
    this.state.placeIndex = (this.state.placeIndex + 1) % SAMPLE_PLACES.length;
    // While the phone is on and location is allowed, save its last known position.
    if (this.state.powered && this.state.permissions.location) this.accessLocation();
    return this.currentPlace();
  }
}

/* ------------------------------------------------- Validate association */
const Validator = {
  isEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
  },

  // Validate_Registration(): name, phone and email must be filled in first
  // (pre-condition of the Set Password use case).
  validateRegistration(details) {
    const errors = {};
    const name = String(details.name || '').trim();
    const phone = onlyDigits(details.phone);
    const email = String(details.email || '').trim().toLowerCase();

    if (name.length < 2) errors.name = 'Enter your name (at least 2 characters).';
    if (phone.length < 10 || phone.length > 15) {
      errors.phone = 'Enter a phone number with 10–15 digits.';
    } else if (Database.data.deletedAccounts.some(account => account.phone === phone)) {
      errors.phone = 'This phone number was used by a deleted account and cannot be registered again.';
    } else if (Database.findUser(phone)) {
      errors.phone = 'This phone number is already registered.';
    }
    if (!this.isEmail(email)) {
      errors.email = 'Enter a valid email address.';
    } else if (Database.data.deletedAccounts.some(account => account.email === email)) {
      errors.email = 'This email was used by a deleted account and cannot be registered again.';
    } else if (Database.findUser(email)) {
      errors.email = 'This email is already registered.';
    }
    return errors;
  },

  // Set Password use case + interview SR-01: a strong password.
  passwordStrength(password) {
    const value = String(password || '');
    const checks = [
      { label: 'at least 8 characters', ok: value.length >= 8 },
      { label: 'an uppercase letter', ok: /[A-Z]/.test(value) },
      { label: 'a lowercase letter', ok: /[a-z]/.test(value) },
      { label: 'a number', ok: /[0-9]/.test(value) },
      { label: 'a special character', ok: /[^A-Za-z0-9\s]/.test(value) },
      { label: 'no spaces', ok: value.length > 0 && !/\s/.test(value) }
    ];
    const missing = checks.filter(c => !c.ok).map(c => c.label);
    return { checks, missing, ok: missing.length === 0 };
  },

  // Splits an SMS like "Helper#2026 contact taylor" into password + command.
  // Command words are not case-sensitive (assumption for open question Q-01).
  parseSMS(text) {
    const trimmed = String(text || '').trim();
    const firstSpace = trimmed.search(/\s/);
    const password = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
    const rest = firstSpace === -1 ? '' : trimmed.slice(firstSpace).trim().replace(/\s+/g, ' ');
    return { password, commandText: rest, upper: rest.toUpperCase() };
  },

  // Validate_SMS(): does the password in the SMS match the user's password?
  async validateSMS(user, parsed) {
    return parsed.password.length > 0 && user.checkPassword(parsed.password);
  },

  // Validate_Requirement(): is this one of the four requirements My Helper can fulfil?
  validateRequirement(parsed) {
    const upper = parsed.upper;
    if (upper === 'LOCATE') return { ok: true, code: 'LOCATE' };
    if (upper === 'SOUND ON') return { ok: true, code: 'SOUND ON' };
    if (upper === 'LOCK') return { ok: true, code: 'LOCK' };
    if (upper.startsWith('CONTACT ')) {
      const name = parsed.commandText.slice('CONTACT '.length).trim();
      if (name) return { ok: true, code: 'CONTACT', name };
    }
    return { ok: false };
  }
};