/* ==========================================================================
   data.js — the "Database"
   UML link: Database class (Figure 12.6) and the DB server node (Figure 12.8).

   SIMULATION: in the case, My Helper stores data in a MySQL server.
   GitHub Pages can only host static files, so this browser's localStorage
   stands in for that database. Data stays in this browser only.
   ========================================================================== */
'use strict';

const STORAGE_KEY = 'myhelper-data-v1';

// Sequence diagram (Figure 12.3): "Can send SMS 3 times a day".
const DAILY_LIMIT = 3;

// Sample screen PIN for the simulated phone. Interview FR-05 says the phone's
// existing PIN unlocks it; 2468 is carried forward from the paired prototype.
const DEVICE_PIN = '2468';

// Fictional places in Tampa used to simulate the phone's GPS position.
const SAMPLE_PLACES = [
  { label: 'Home', lat: 27.9506, lng: -82.4572 },
  { label: 'USF Library', lat: 28.0597, lng: -82.4123 },
  { label: 'Ybor City cafe', lat: 27.9606, lng: -82.4370 },
  { label: 'Westshore office', lat: 27.9525, lng: -82.5260 }
];

// Fictional contacts (555 numbers are reserved for fiction). Same names as the prototype.
const SAMPLE_CONTACTS = [
  { name: 'Alex Morgan', phone: '2025550101' },
  { name: 'Alex Martin', phone: '2025550102' },
  { name: 'Alex Moore', phone: '2025550103' },
  { name: 'Alex Moss', phone: '2025550104' },
  { name: 'Taylor Lee', phone: '2025550105' },
  { name: 'Sam Rivera', phone: '2025550106' },
  { name: 'Mom', phone: '2025550107' }
];

// Demo account so an instructor can explore without setting anything up.
// This is fictional sample data, not a real credential.
const DEMO_ACCOUNT = {
  name: 'Jordan Demo',
  phone: '2025550100',
  email: 'demo@myhelper.test',
  password: 'Helper#2026'
};
const DEMO_ADMIN = {
  name: 'Alex Admin',
  phone: '2025550110',
  email: 'admin@myhelper.test',
  password: 'Admin#2026'
};
const DEMO_SUSPENDED_OWNER = {
  name: 'Morgan Suspended',
  phone: '2025550130',
  email: 'suspended@myhelper.test',
  password: 'Suspended#2026'
};
const DEMO_FAILED_OWNER = {
  name: 'Casey Watch',
  phone: '2025550131',
  email: 'watch@myhelper.test',
  password: 'Watch#2026'
};
const DEMO_OWNER_PHONES = [
  DEMO_ACCOUNT.phone,
  DEMO_SUSPENDED_OWNER.phone,
  DEMO_FAILED_OWNER.phone
];
// These are registration examples only; this account is not created until someone registers it.
const DEMO_USER_ACCOUNT = {
  name: 'Taylor Sample',
  phone: '2025550120',
  email: 'user@myhelper.test',
  password: 'HelperUser#2026'
};
const DEMO_SENDER = '2025550199'; // the "borrowed phone" in sample data

const Database = {
  data: null,

  emptyData() {
    return {
      version: 1,
      users: [],          // User records (name, phone, email, role, password hash)
      devices: {},        // phone number -> simulated device state
      messages: [],       // SMS history: requests in and replies out
      failedAttempts: [], // FR-07 / SR-03: failed password attempts
      locations: [],      // DR-02: location history
      usage: {},          // phone number -> { date, count } for the daily limit
      deletedDemoOwners: []
    };
  },

  load() {
    let parsed = null;
    try {
      parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      parsed = null;
    }
    this.data = parsed && Array.isArray(parsed.users)
      ? Object.assign(this.emptyData(), parsed)
      : this.emptyData();
    if (!Array.isArray(this.data.deletedDemoOwners)) this.data.deletedDemoOwners = [];
    return this.data;
  },

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch (error) {
      console.warn('My Helper: could not save to localStorage', error);
      return false;
    }
  },

  newId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  },

  // Find a user by phone number or email address.
  findUser(identifier) {
    const value = String(identifier || '').trim().toLowerCase();
    if (!value) return null;
    const digits = onlyDigits(value);
    return this.data.users.find(user =>
      user.email === value || (digits.length >= 7 && user.phone === digits)
    ) || null;
  },

  messagesFor(phone) {
    return this.data.messages.filter(m => m.owner === phone);
  },

  failedAttemptsFor(phone) {
    return this.data.failedAttempts.filter(a => a.owner === phone);
  },

  locationsFor(phone) {
    return this.data.locations.filter(l => l.owner === phone);
  },

  // BR-04: deleting an account permanently removes all of its data.
  deleteAccount(phone) {
    const d = this.data;
    if (DEMO_OWNER_PHONES.includes(phone) && !d.deletedDemoOwners.includes(phone)) {
      d.deletedDemoOwners.push(phone);
    }
    d.users = d.users.filter(u => u.phone !== phone);
    delete d.devices[phone];
    delete d.usage[phone];
    d.messages = d.messages.filter(m => m.owner !== phone);
    d.failedAttempts = d.failedAttempts.filter(a => a.owner !== phone);
    d.locations = d.locations.filter(l => l.owner !== phone);
    return this.save();
  },

  resetAll() {
    this.data = this.emptyData();
    this.save();
  }
};

/* --------------------------------------------------------------------------
   Sample data: creates demo owner/admin and dashboard accounts the first time
   the site is opened in a browser. The demo owner gets past History activity.
   -------------------------------------------------------------------------- */
async function ensureDemoData() {
  const demoOwner = Database.findUser(DEMO_ACCOUNT.phone);
  if (!demoOwner && !Database.findUser(DEMO_ACCOUNT.email) && !Database.data.deletedDemoOwners.includes(DEMO_ACCOUNT.phone)) {
    const phone = DEMO_ACCOUNT.phone;
    Database.data.users.push({
      name: DEMO_ACCOUNT.name,
      phone,
      email: DEMO_ACCOUNT.email,
      role: 'owner',
      status: 'active',
      passwordHash: await hashPassword(DEMO_ACCOUNT.password, phone),
      createdAt: daysAgo(14, 10, 0)
    });
    Database.data.devices[phone] = Device.createState();

    // Yesterday: one successful LOCATE, one CONTACT, and one failed attempt.
    const home = SAMPLE_PLACES[0];
    const locateAt = daysAgo(1, 9, 12);
    const contactAt = daysAgo(1, 9, 20);
    const failedAt = daysAgo(1, 23, 41);
    const mapLink = `https://maps.google.com/?q=${home.lat},${home.lng}`;

    Database.data.messages.push(
      { id: Database.newId('sms'), owner: phone, direction: 'in', from: DEMO_SENDER, to: phone, text: '•••••• LOCATE', at: locateAt, result: 'completed' },
      { id: Database.newId('sms'), owner: phone, direction: 'out', from: phone, to: DEMO_SENDER, text: `MyHelper LOCATE: Live location: ${home.label} (${home.lat}, ${home.lng}). Map: ${mapLink}`, at: locateAt, result: 'completed' },
      { id: Database.newId('sms'), owner: phone, direction: 'in', from: DEMO_SENDER, to: phone, text: '•••••• CONTACT Taylor', at: contactAt, result: 'completed' },
      { id: Database.newId('sms'), owner: phone, direction: 'out', from: phone, to: DEMO_SENDER, text: 'MyHelper CONTACT: Taylor Lee: (202) 555-0105', at: contactAt, result: 'completed' },
      { id: Database.newId('sms'), owner: phone, direction: 'in', from: '2025550142', to: phone, text: '•••••• LOCK', at: failedAt, result: 'failed-password' },
      { id: Database.newId('sms'), owner: phone, direction: 'out', from: phone, to: '2025550142', text: GENERIC_REPLY, at: failedAt, result: 'failed-password' }
    );
    Database.data.failedAttempts.push({ id: Database.newId('fail'), owner: phone, from: '2025550142', at: failedAt });
    Database.data.locations.push({ owner: phone, label: home.label, lat: home.lat, lng: home.lng, at: locateAt, source: 'Live GPS' });
  }

  const demoAdmin = Database.findUser(DEMO_ADMIN.phone);
  if (!demoAdmin && !Database.findUser(DEMO_ADMIN.email)) {
    const phone = DEMO_ADMIN.phone;
    Database.data.users.push({
      name: DEMO_ADMIN.name,
      phone,
      email: DEMO_ADMIN.email,
      role: 'admin',
      status: 'active',
      passwordHash: await hashPassword(DEMO_ADMIN.password, phone),
      createdAt: new Date().toISOString()
    });
    Database.data.devices[phone] = Device.createState();
  }

  const suspendedOwner = Database.findUser(DEMO_SUSPENDED_OWNER.phone);
  if (!suspendedOwner && !Database.findUser(DEMO_SUSPENDED_OWNER.email) && !Database.data.deletedDemoOwners.includes(DEMO_SUSPENDED_OWNER.phone)) {
    const phone = DEMO_SUSPENDED_OWNER.phone;
    Database.data.users.push({
      name: DEMO_SUSPENDED_OWNER.name,
      phone,
      email: DEMO_SUSPENDED_OWNER.email,
      role: 'owner',
      status: 'suspended',
      passwordHash: await hashPassword(DEMO_SUSPENDED_OWNER.password, phone),
      createdAt: daysAgo(7, 12, 0)
    });
    Database.data.devices[phone] = Device.createState();
  }

  const failedOwner = Database.findUser(DEMO_FAILED_OWNER.phone);
  if (!failedOwner && !Database.findUser(DEMO_FAILED_OWNER.email) && !Database.data.deletedDemoOwners.includes(DEMO_FAILED_OWNER.phone)) {
    const phone = DEMO_FAILED_OWNER.phone;
    Database.data.users.push({
      name: DEMO_FAILED_OWNER.name,
      phone,
      email: DEMO_FAILED_OWNER.email,
      role: 'owner',
      status: 'active',
      passwordHash: await hashPassword(DEMO_FAILED_OWNER.password, phone),
      createdAt: daysAgo(3, 12, 0)
    });
    Database.data.devices[phone] = Device.createState();

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const elapsedToday = now.getTime() - startOfDay.getTime();
    for (let i = 0; i < 4; i++) {
      const at = new Date(startOfDay.getTime() + elapsedToday * (i + 1) / 5);
      Database.data.failedAttempts.push({
        id: Database.newId('fail'),
        owner: phone,
        from: `202555018${i}`,
        at: at.toISOString()
      });
    }
  }

  for (const record of Database.data.users) {
    if (record.role === 'user' || !record.role) record.role = 'owner';
    if (!record.status) record.status = 'active';
  }

  return Database.save();
}

function daysAgo(days, hour, minute) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}