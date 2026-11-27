/* Application bootstrap, role guards and session helpers. */
const App = (() => {
  const DASHBOARD = {
    customer: '/customer/dashboard.html',
    rider: '/rider/dashboard.html',
    owner: '/owner/dashboard.html'
  };
  const LOGIN = {
    customer: '/customer/login.html',
    rider: '/rider/login.html',
    owner: '/owner/login.html'
  };
  let user = null;

  async function boot({ role, page, init }) {
    try {
      const payload = await API.get('/auth/me');
      user = payload.user;
    } catch (_) { user = null; }
    if (!user) { window.location.replace(LOGIN[role] || '/index.html'); return; }
    if (role && user.role !== role) { window.location.replace(DASHBOARD[user.role] || '/index.html'); return; }
    UI.shell({ role, page, user });
    try {
      await init(user);
    } catch (error) {
      console.error(error);
      UI.setMain(`<div class="alert danger">${UI.esc(error.message || 'Unable to load this page.')}</div>`);
    }
  }

  async function bootAuth(role) {
    try {
      const payload = await API.get('/auth/me');
      if (payload.user && (!role || payload.user.role === role)) {
        window.location.replace(DASHBOARD[payload.user.role] || '/index.html');
      }
    } catch (_) { /* not signed in: show the form */ }
  }

  function bindLogin(role, formId, errorId) {
    const form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const errorEl = document.getElementById(errorId);
      const button = form.querySelector('[type=submit]');
      if (errorEl) errorEl.textContent = '';
      if (button) button.disabled = true;
      try {
        await API.post('/auth/login', {
          email: form.email.value.trim(), password: form.password.value
        });
        window.location.replace(DASHBOARD[role]);
      } catch (error) {
        if (errorEl) errorEl.textContent = error.message;
        else UI.toast(error.message, 'error');
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  async function logout() {
    try { await API.post('/auth/logout', {}); } catch (_) { /* still clear the page */ }
    window.location.replace('/index.html');
  }

  function watch(milliseconds, callback) {
    setInterval(async () => {
      if (document.hidden) return;
      try { await callback(); } catch (error) { console.warn('Polling skipped:', error.message); }
    }, milliseconds);
  }

  return { boot, bootAuth, bindLogin, logout, watch, get user() { return user; } };
})();
