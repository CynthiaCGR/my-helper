/* History page — ShowReceivedSMS(), the Messages list (component diagram),
   interview FR-07 (failed attempt log) and DR-02 (location history). */
'use strict';

const RESULT_LABELS = {
  completed: ['Completed', ''],
  'not-completed': ['Could not complete', 'pill-warn'],
  'failed-password': ['Wrong password', 'pill-error'],
  'invalid-command': ['Invalid command', 'pill-error'],
  limit: ['Daily limit reached', 'pill-warn'],
  received: ['Received', 'pill-muted']
};

App.ready.then(user => {
  if (!App.requireRole('owner')) return;

  const filter = document.getElementById('sms-filter');

  // rows: arrays of [html, className]. Each cell gets a data-label so the
  // table can stack into cards on narrow screens (see style.css).
  function table(headings, rows, emptyText) {
    if (!rows.length) return `<p class="empty">${emptyText}</p>`;
    const body = rows.map(cells => '<tr>' + cells.map(([html, cls], i) =>
      `<td data-label="${headings[i]}"${cls ? ` class="${cls}"` : ''}>${html}</td>`).join('') + '</tr>').join('');
    return `<div class="table-wrap"><table class="stack">
      <thead><tr>${headings.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${body}</tbody></table></div>`;
  }

  function resultPill(code) {
    const [label, cls] = RESULT_LABELS[code] || [code, 'pill-muted'];
    return `<span class="pill ${cls}">${label}</span>`;
  }

  function newestFirst(list) {
    return list.slice().sort((a, b) => b.at.localeCompare(a.at));
  }

  function renderStats() {
    const messages = Database.messagesFor(user.phone);
    const failed = Database.failedAttemptsFor(user.phone);
    const stats = [
      [messages.filter(m => m.direction === 'in').length, 'Requests received'],
      [messages.filter(m => m.direction === 'in' && m.result === 'completed').length, 'Completed'],
      [failed.length, 'Failed password attempts', failed.length > 0],
      [MyHelper.remainingToday(user.phone) + ' of ' + DAILY_LIMIT, 'Requests left today']
    ];
    document.getElementById('stats').innerHTML = stats
      .map(([value, label, alert]) => `<div class="stat${alert ? ' alert' : ''}"><b>${value}</b><span>${label}</span></div>`)
      .join('');
  }

  function renderFailed() {
    const rows = newestFirst(Database.failedAttemptsFor(user.phone)).map(a => [
      [formatTime(a.at), 'nowrap'],
      [formatPhone(a.from), 'nowrap'],
      ['No action taken. A generic reply was sent.']
    ]);
    document.getElementById('failed-table').innerHTML =
      table(['When', 'Sent from', 'Outcome'], rows, 'No failed attempts. Nobody has tried a wrong password.');
  }

  function renderSms() {
    const all = Database.messagesFor(user.phone);
    const shown = newestFirst(all.filter(m => filter.value === 'all' || m.direction === filter.value));
    document.getElementById('sms-count').textContent = `${shown.length} message${shown.length === 1 ? '' : 's'}`;
    const rows = shown.map(m => [
      [formatTime(m.at), 'nowrap'],
      [m.direction === 'in' ? 'Received' : 'Reply sent', 'nowrap'],
      [formatPhone(m.direction === 'in' ? m.from : m.to), 'nowrap'],
      [escapeHtml(m.text), 'message'],
      [resultPill(m.result), 'nowrap']
    ]);
    const emptyText = all.length
      ? 'No messages match this filter.'
      : 'No messages yet. Send a command from the <a href="simulator.html">simulator</a>.';
    document.getElementById('sms-table').innerHTML =
      table(['When', 'Type', 'Other phone', 'Message', 'Result'], rows, emptyText);
  }

  function renderLocations() {
    const rows = newestFirst(Database.locationsFor(user.phone)).map(l => [
      [formatTime(l.at), 'nowrap'],
      [escapeHtml(l.label)],
      [`${l.lat}, ${l.lng}`, 'nowrap'],
      [escapeHtml(l.source), 'nowrap']
    ]);
    document.getElementById('location-table').innerHTML =
      table(['Captured', 'Place', 'Coordinates', 'Source'], rows, 'No locations yet. Send LOCATE from the simulator.');
  }

  filter.addEventListener('change', renderSms);
  renderStats();
  renderFailed();
  renderSms();
  renderLocations();
});