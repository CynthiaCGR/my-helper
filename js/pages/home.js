/* Home page: adjusts the main buttons when someone is already logged in. */
'use strict';

App.ready.then(user => {
  if (!user) return;
  document.getElementById('hero-actions').innerHTML = `
    <a class="btn btn-primary" href="simulator.html">Open the simulator →</a>
    <a class="btn" href="history.html">View your history</a>`;
});