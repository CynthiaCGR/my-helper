/* ==========================================================================
   data.js — the "Database"
   UML link: Database class (Figure 12.6) and the DB server node (Figure 12.8).

   SIMULATION: in the case, My Helper stores data in a MySQL server.
   GitHub Pages can only host static files, so this browser's localStorage
   stands in for that database. Data stays in this browser only.
   ========================================================================== */
'use strict';

const STORAGE_KEY = 'myhelper-data-v1';

// Demo allowance: each owner may send up to 10 SMS requests per day.
const DAILY_LIMIT = 10;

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

// Registration sample; this Owner does not exist until the form is submitted.
const DEMO_OWNER_ACCOUNT = {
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
  DEMO_SUSPENDED_OWNER.phone,
  DEMO_FAILED_OWNER.phone
];
const DEMO_SENDER = '2025550199'; // the "borrowed phone" in sample data

const Database = {
  data: null,
  needsLegacyDemoOwnerMigration: false,

  emptyData() {
    return {
      version: 2,
      users: [],          // User records (name, phone, email, role, password hash)
      devices: {},        // phone number -> simulated device state
      messages: [],       // SMS history: requests in and replies out
      failedAttempts: [], // FR-07 / SR-03: failed password attempts
      locations: [],      // DR-02: location history
      usage: {},          // phone number -> { date, count } for the daily limit
      deletedDemoOwners: [],
      deletedAccounts: [] // phone/email pairs blocked from future registration
    };
  },

  load() {
    let parsed = null;
    try {
      parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      parsed = null;
    }
    this.needsLegacyDemoOwnerMigration = Boolean(
      parsed && Array.isArray(parsed.users) && Number(parsed.version || 1) < 2
    );
    this.data = parsed && Array.isArray(parsed.users)
      ? Object.assign(this.emptyData(), parsed)
      : this.emptyData();
    this.data.version = 2;
    if (!Array.isArray(this.data.deletedDemoOwners)) this.data.deletedDemoOwners = [];
    if (!Array.isArray(this.data.deletedAccounts)) this.data.deletedAccounts = [];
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

  // BR-04: remove account activity and block its phone/email from registration.
  deleteAccount(phone, preventRegistration = true) {
    const d = this.data;
    const user = d.users.find(record => record.phone === phone);
    if (preventRegistration && user && !d.deletedAccounts.some(deleted =>
      deleted.phone === user.phone || (user.email && deleted.email === user.email)
    )) {
      d.deletedAccounts.push({ phone: user.phone, email: user.email });
    }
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
    const deletedAccounts = this.data.deletedAccounts;
    this.data = this.emptyData();
    this.data.deletedAccounts = deletedAccounts;
    return this.save();
  }
};

/* --------------------------------------------------------------------------
   Sample data: creates the demo admin and dashboard accounts the first time
   the site is opened in a browser.
   -------------------------------------------------------------------------- */
async function ensureDemoData() {
  if (Database.needsLegacyDemoOwnerMigration) {
    Database.needsLegacyDemoOwnerMigration = false;
    Database.deleteAccount(DEMO_OWNER_ACCOUNT.phone, false);
    Database.data.deletedDemoOwners = Database.data.deletedDemoOwners.filter(
      phone => phone !== DEMO_OWNER_ACCOUNT.phone
    );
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