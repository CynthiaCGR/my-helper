/* ==========================================================================
   app.js — shared code used by every page
   (header, navigation, footer, login session, messages, small helpers)
   ========================================================================== */
'use strict';

/* ---- Small helpers ---------------------------------------------------- */
function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function formatPhone(value) {
  let digits = onlyDigits(value);
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  return digits;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function formatTime(iso) {
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatRole(role) {
  return role === 'admin' ? 'Administrator' : 'Owner';
}

/* ---- Login session (stored in this browser only) ----------------------- */
const Session = {
  KEY: 'myhelper-session',
  get() { try { return localStorage.getItem(this.KEY); } catch (e) { return null; } },
  set(phone) { try { localStorage.setItem(this.KEY, phone); } catch (e) { /* ignore */ } },
  clear() { try { localStorage.removeItem(this.KEY); } catch (e) { /* ignore */ } }
};

/* ---- One-time message shown on the next page (e.g. after redirect) ----- */
const Flash = {
  KEY: 'myhelper-flash',
  set(message, type = 'success') {
    try { sessionStorage.setItem(this.KEY, JSON.stringify({ message, type })); } catch (e) { /* ignore */ }
  },
  take() {
    try {
      const value = JSON.parse(sessionStorage.getItem(this.KEY));
      sessionStorage.removeItem(this.KEY);
      return value;
    } catch (e) { return null; }
  }
};

function showToast(message, type = 'success') {
  let region = document.getElementById('toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'toast-region';
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  region.append(toast);
  setTimeout(() => toast.classList.add('leaving'), 4200);
  setTimeout(() => toast.remove(), 4600);
}

// Shows or clears an inline error under a form field.
function setFieldError(input, message) {
  const field = input.closest('.field');
  let error = field.querySelector('.field-error');
  if (!error) {
    error = document.createElement('p');
    error.className = 'field-error';
    error.id = input.id + '-error';
    field.append(error);
  }
  error.textContent = message || '';
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  if (message) input.setAttribute('aria-describedby', error.id);
  else input.removeAttribute('aria-describedby');
}

/* ---- Layout ------------------------------------------------------------ */
const NAV_LINKS = {
  public: [
    { href: 'index.html', label: 'Home', page: 'home' },
    { href: 'commands.html', label: 'Commands', page: 'commands' }
  ],
  owner: [
    { href: 'index.html', label: 'Home', page: 'home' },
    { href: 'commands.html', label: 'Commands', page: 'commands' },
    { href: 'simulator.html', label: 'Simulator', page: 'simulator' },
    { href: 'history.html', label: 'History', page: 'history' },
    { href: 'account.html', label: 'Account', page: 'account' }
  ],
  admin: [
    { href: 'index.html', label: 'Home', page: 'home' },
    { href: 'commands.html', label: 'Commands', page: 'commands' },
    { href: 'admin.html', label: 'Dashboard', page: 'admin' }
  ]
};

function renderHeader(user) {
  const holder = document.getElementById('site-header');
  if (!holder) return;
  const current = document.body.dataset.page;
  const navLinks = !user ? NAV_LINKS.public : user.role === 'admin' ? NAV_LINKS.admin : NAV_LINKS.owner;
  const links = navLinks.map(link =>
    `<a href="${link.href}"${link.page === current ? ' aria-current="page"' : ''}>${link.label}</a>`
  ).join('');
  const accountArea = user
    ? `<span class="nav-user">Hi, ${escapeHtml(user.name.split(' ')[0])} · ${formatRole(user.role)}</span>
       <button type="button" class="btn btn-small" id="logout-button">Log out</button>`
    : `<a href="login.html"${current === 'login' ? ' aria-current="page"' : ''}>Log in</a>
       <a href="register.html" class="btn btn-primary btn-small">Register</a>`;

  holder.innerHTML = `
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="index.html">
          <img src="assets/logo.svg" alt="" width="34" height="34">
          <span>My Helper</span>
        </a>
        <span class="badge">SIMULATION</span>
        <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>
        <nav id="site-nav" class="site-nav" aria-label="Main">
          <div class="nav-links">${links}</div>
          <div class="nav-account">${accountArea}</div>
        </nav>
      </div>
    </header>
    <div class="sim-banner">
      <strong>Browser simulation:</strong> no real SMS is sent, no real phone is controlled and data stays in this browser. Use fictional details only.
    </div>`;

  const toggle = holder.querySelector('.nav-toggle');
  const nav = holder.querySelector('.site-nav');
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });

  const logout = document.getElementById('logout-button');
  if (logout) logout.addEventListener('click', () => {
    Session.clear();
    Flash.set('You have been logged out.', 'info');
    window.location.href = 'login.html';
  });
}

function renderFooter() {
  const holder = document.getElementById('site-footer');
  if (!holder) return;
  holder.innerHTML = `
    <footer class="site-footer">
      <div class="footer-inner">
        <span class="footer-brand">MY HELPER</span>
        <span>ISM 3113 Final Project · Case 12</span>
        <small>Classroom simulation. Keep real personal information out of this site.</small>
      </div>
    </footer>`;
}

/* ---- Start-up ---------------------------------------------------------- */
const App = {
  user: null,
  sessionNotice: null,

  async init() {
    Database.load();
    await ensureDemoData();
    const record = Database.findUser(Session.get());
    if (!record) Session.clear();
    if (record && record.role === 'owner' && record.status === 'suspended') {
      Session.clear();
      this.user = null;
      this.sessionNotice = 'Your account is suspended. Contact the administrator.';
      Flash.set(this.sessionNotice, 'info');
    } else {
      this.user = record ? new User(record) : null;
    }
    renderHeader(this.user);
    renderFooter();
    const flash = Flash.take();
    if (flash) showToast(flash.message, flash.type);
    return this.user;
  },

  confirmTwice(button, idleText, armedText, action) {
    let armed = false;
    let timer = null;
    const disarm = () => {
      armed = false;
      button.textContent = idleText;
      button.classList.remove('armed');
    };
    button.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        button.textContent = armedText;
        button.classList.add('armed');
        timer = setTimeout(disarm, 5000);
        return;
      }
      clearTimeout(timer);
      disarm();
      action();
    });
  },

  // Pages that need a logged-in user call this first.
  requireLogin() {
    return this.requireRole('owner');
  },

  requireRole(role) {
    if (this.user && this.user.role === role) return true;
    const page = window.location.pathname.split('/').pop() || 'index.html';
    const message = this.user
      ? `That page is for ${role === 'admin' ? 'administrators' : 'owners'} only.`
      : this.sessionNotice || 'Please log in to use that page.';
    this.sessionNotice = null;
    if (this.user) Session.clear();
    Flash.set(message, 'info');
    window.location.href = 'login.html?next=' + encodeURIComponent(page) + '&role=' + encodeURIComponent(role);
    return false;
  }
};

// Every page script waits for this before running.
App.ready = App.init();