/* Commands page — the "Requirements page" from the deployment diagram.
   The list is built from the same COMMANDS data the simulator uses. */
'use strict';

App.ready.then(() => {
  document.getElementById('limit-text').textContent = DAILY_LIMIT;
  document.getElementById('command-list').innerHTML = COMMANDS.map(command => `
    <article class="card command-card">
      <p class="eyebrow">${escapeHtml(command.requirement)}</p>
      <code class="syntax">${escapeHtml(command.syntax)}</code>
      <p>${escapeHtml(command.description)}</p>
      <p class="small muted" style="margin:0">Example text: <code>[password] ${escapeHtml(command.example)}</code></p>
    </article>`).join('');
});