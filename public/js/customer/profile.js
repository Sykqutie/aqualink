App.boot({ role: 'customer', page: 'profile', init: async (user) => {
  const profile = (await API.get('/auth/profile')).profile || {};
  UI.setMain(`
    <div class="page-header"><div><h1>My profile</h1><p>Manage your personal details and password.</p></div></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Contact details</h2></div>
        <form id="profile-form" class="stack" novalidate>
          <label class="field">Full name<input name="fullName" value="${UI.esc(profile.full_name || user.fullName)}" required minlength="2"></label>
          <label class="field">Contact number<input name="phone" value="${UI.esc(profile.phone || '')}" required pattern="[0-9+\-\s()]{7,20}"></label>
          <label class="field">Email<input value="${UI.esc(user.email)}" disabled></label>
          <label class="field">Delivery address<textarea name="address" required minlength="5">${UI.esc(profile.address || '')}</textarea></label>
          <button class="btn primary" type="submit">Save changes</button>
        </form>
      </div>
      <div class="card"><div class="card-head"><h2>Security</h2></div>
        <form id="password-form" class="stack" novalidate>
          <div class="alert info">Use a password of at least 8 characters. Never share your login details.</div>
          <label class="field">New password<input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></label>
          <label class="field">Confirm new password<input name="confirm" type="password" minlength="8" required autocomplete="new-password"></label>
          <div class="field-error" id="password-error"></div>
          <button class="btn" type="submit">Change password</button>
        </form>
        <div class="mt-3"><button class="btn" id="logout">Log out</button></div>
      </div>
    </div>`);
  document.getElementById('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try {
      await API.patch('/auth/profile', { fullName: form.fullName.value, phone: form.phone.value, address: form.address.value });
      UI.toast('Profile updated.', 'success');
    } catch (error) { UI.toast(error.message, 'error'); }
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
