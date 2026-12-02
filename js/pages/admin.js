/* Administrator dashboard — owner account actions and aggregate activity only. */
'use strict';

App.ready.then(() => {
  if (!App.requireRole('admin')) return;

  const statsElement = document.getElementById('admin-stats');
  const tableElement = document.getElementById('owner-table');
  const headings = ['Name', 'Email', 'Phone', 'Registered', 'Status', 'Requests today', 'Failed attempts', 'Actions'];

  function renderDashboard() {
    const owners = Database.data.users.filter(user => user.role === 'owner');
    const ownerPhones = new Set(owners.map(owner => owner.phone));
    const today = localDateKey();
    const failedToday = Database.data.failedAttempts.filter(attempt =>
      ownerPhones.has(attempt.owner) && localDateKey(new Date(attempt.at)) === today
    );
    const requestsUsed = owner => Number(MyHelper.usage(owner.phone).count) || 0;
    const activeOwners = owners.filter(owner => owner.status === 'active');
    const suspendedOwners = owners.filter(owner => owner.status === 'suspended');
    const limitOwners = owners.filter(owner => requestsUsed(owner) >= DAILY_LIMIT);
    const totalRequests = owners.reduce((total, owner) => total + requestsUsed(owner), 0);

    const stats = [
      [owners.length, 'Total owner accounts'],
      [activeOwners.length, 'Active accounts'],
      [suspendedOwners.length, 'Suspended accounts'],
      [totalRequests, 'Requests used today'],
      [failedToday.length, 'Failed password attempts today', failedToday.length ? 'alert' : ''],
      [limitOwners.length, 'Accounts at daily limit today', limitOwners.length ? 'alert' : '']
    ];
    statsElement.innerHTML = stats
      .map(([value, label, style]) => `<div class="stat${style ? ' ' + style : ''}"><b>${value}</b><span>${label}</span></div>`)
      .join('');

    const rows = owners.slice().sort((a, b) => a.name.localeCompare(b.name)).map(owner => {
      const attempts = Database.data.failedAttempts.filter(attempt => attempt.owner === owner.phone);
      const latest = attempts.slice().sort((a, b) => b.at.localeCompare(a.at))[0];
      const registered = new Date(owner.createdAt);
      const registeredDate = Number.isNaN(registered.getTime()) ? 'Unknown' : registered.toLocaleDateString();
      const suspended = owner.status === 'suspended';
      const toggleLabel = suspended ? 'Reactivate' : 'Suspend';
      const cells = [
        escapeHtml(owner.name),
        escapeHtml(owner.email),
        escapeHtml(formatPhone(owner.phone)),
        escapeHtml(registeredDate),
        `<span class="pill${suspended ? ' pill-error' : ''}">${suspended ? 'Suspended' : 'Active'}</span>`,
        `${requestsUsed(owner)} of ${DAILY_LIMIT}`,
        `${attempts.length} · Latest: ${latest ? escapeHtml(formatTime(latest.at)) : 'None'}`,
        `<div class="button-row" style="margin-top:0">
          <button type="button" class="btn btn-small" data-owner-action="toggle-status" data-phone="${escapeHtml(owner.phone)}" aria-label="${toggleLabel} ${escapeHtml(owner.name)}">${toggleLabel}</button>
          <button type="button" class="btn btn-small" data-owner-action="reset-limit" data-phone="${escapeHtml(owner.phone)}" aria-label="Reset daily limit for ${escapeHtml(owner.name)}">Reset daily limit</button>
          <button type="button" class="btn btn-danger btn-small" data-owner-action="delete" data-phone="${escapeHtml(owner.phone)}" aria-label="Delete ${escapeHtml(owner.name)}">Delete</button>
        </div>`
      ];
      return '<tr>' + cells.map((value, index) =>
        `<td data-label="${headings[index]}">${value}</td>`
      ).join('') + '</tr>';
    });

    tableElement.innerHTML = rows.length
      ? `<div class="table-wrap"><table class="stack">
          <thead><tr>${headings.map(heading => `<th scope="col">${heading}</th>`).join('')}</tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table></div>`
      : '<p class="empty">No owner accounts yet.</p>';

    tableElement.querySelectorAll('button[data-owner-action="delete"]').forEach(button => {
      const phone = button.dataset.phone;
      App.confirmTwice(button, 'Delete', 'Click again to delete permanently', () => {
        const owner = Database.data.users.find(user => user.phone === phone && user.role === 'owner');
        if (!owner) {
          showToast('That owner account is no longer available.', 'error');
          renderDashboard();
          return;
        }
        if (!Database.deleteAccount(phone)) {
          Database.load();
          showToast('Could not save the account deletion.', 'error');
          renderDashboard();
          return;
        }
        showToast(`${owner.name}'s account was deleted.`, 'info');
        renderDashboard();
      });
    });
  }

  tableElement.addEventListener('click', event => {
    const button = event.target.closest('button[data-owner-action]');
    if (!button) return;

    const phone = button.dataset.phone;
    const owner = Database.data.users.find(user => user.phone === phone && user.role === 'owner');
    if (!owner) return;

    if (button.dataset.ownerAction === 'toggle-status') {
      const previousStatus = owner.status;
      owner.status = previousStatus === 'suspended' ? 'active' : 'suspended';
      if (!Database.save()) {
        owner.status = previousStatus;
        showToast('Could not save the account status change.', 'error');
        renderDashboard();
        return;
      }
      showToast(`${owner.name} was ${owner.status === 'suspended' ? 'suspended' : 'reactivated'}.`, 'info');
      renderDashboard();
    } else if (button.dataset.ownerAction === 'reset-limit') {
      if (!MyHelper.resetToday(phone)) {
        Database.load();
        showToast('Could not save the daily limit reset.', 'error');
        renderDashboard();
        return;
      }
      showToast(`Daily limit reset for ${owner.name}.`, 'info');
      renderDashboard();
    }
  });

  App.confirmTwice(
    document.getElementById('reset-button'),
    'Reset all sample data',
    'Click again to reset everything',
    async () => {
      Database.resetAll();
      if (!(await ensureDemoData())) {
        Database.load();
        showToast('Could not save the sample data reset.', 'error');
        renderDashboard();
        return;
      }
      renderDashboard();
      showToast('Sample data reset. Demo accounts restored.', 'info');
    }
  );

  renderDashboard();
});
