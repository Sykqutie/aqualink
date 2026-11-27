App.boot({ role: 'rider', page: 'profile', init: async (user) => {
  const profile = (await API.get('/auth/profile')).profile || {};
  const deliveries = (await API.get('/deliveries/history')).deliveries || [];
  const collected = deliveries.reduce((sum, item) => sum + Number(item.order && item.order.cod && item.order.cod.amount || 0), 0);
  UI.setMain(`
    <div class="page-header"><div><h1>Rider profile</h1><p>Your contact details and performance summary.</p></div></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Personal details</h2></div>
        <form id="profile-form" class="stack" novalidate>
          <label class="field">Full name<input name="fullName" value="${UI.esc(profile.full_name || user.fullName)}" required></label>
          <label class="field">Contact number<input name="phone" value="${UI.esc(profile.phone || '')}" required pattern="[0-9+\-\s()]{7,20}"></label>
          <label class="field">Email<input value="${UI.esc(user.email)}" disabled></label>
          <button class="btn primary" type="submit">Save changes</button>
        </form>
      </div>
      <div class="stack">
        <div class="card"><div class="card-head"><h2>Performance</h2></div>
          <div class="grid cols-2">
            ${UI.statCard('Deliveries', deliveries.length, 'Completed', 'teal')}
            ${UI.statCard('COD collected', UI.money(collected), 'All time')}
          </div>
        </div>
        <div class="card"><div class="card-head"><h2>Security</h2></div>
          <form id="password-form" class="stack" novalidate>
            <label class="field">New password<input name="newPassword" type="password" minlength="8" required></label>
            <label class="field">Confirm password<input name="confirm" type="password" minlength="8" required></label>
            <div class="field-error" id="password-error"></div>
            <button class="btn" type="submit">Change password</button>
          </form>
          <div class="mt-2"><button class="btn" id="logout">Log out</button></div>
        </div>
      </div>
    </div>`);
  document.getElementById('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try { await API.patch('/auth/profile', { fullName: form.fullName.value, phone: form.phone.value }); UI.toast('Profile updated.', 'success'); }
    catch (error) { UI.toast(error.message, 'error'); }
  });
  document.getElementById('password-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const error = document.getElementById('password-error'); error.textContent = '';
    if (form.newPassword.value !== form.confirm.value) { error.textContent = 'Passwords do not match.'; return; }
    try { await API.patch('/auth/password', { newPassword: form.newPassword.value }); UI.toast('Password updated.', 'success'); form.reset(); }
    catch (err) { error.textContent = err.message; }
  });
  document.getElementById('logout').addEventListener('click', App.logout);
}
});
