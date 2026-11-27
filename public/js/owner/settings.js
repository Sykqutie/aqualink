App.boot({ role: 'owner', page: 'settings', init: async (user) => {
  const settings = (await API.get('/admin/settings')).settings || {};
  UI.setMain(`
    <div class="page-header"><div><h1>Settings</h1><p>Business information and account security.</p></div></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Business details</h2></div>
        <form id="settings-form" class="stack" novalidate>
          <label class="field">Business name<input name="businessName" value="${UI.esc(settings.business_name || 'AquaLink Water Refilling Station')}" required></label>
          <label class="field">Contact number<input name="contactNumber" value="${UI.esc(settings.contact_number || '')}" pattern="[0-9+\-\s()]{7,20}"></label>
          <label class="field">Email<input name="email" type="email" value="${UI.esc(settings.email || '')}"></label>
          <label class="field">Address<textarea name="address">${UI.esc(settings.address || '')}</textarea></label>
          <label class="field">Default low-stock threshold<input name="lowStockThreshold" type="number" min="0" value="${settings.low_stock_threshold || 10}"></label>
          <button class="btn primary" type="submit">Save settings</button>
        </form>
      </div>
      <div class="stack">
        <div class="card"><div class="card-head"><h2>Owner account</h2></div>
          <form id="owner-form" class="stack" novalidate>
            <label class="field">Full name<input name="fullName" value="${UI.esc(user.fullName)}" required></label>
            <label class="field">Contact number<input name="phone" value="${UI.esc(user.profile && user.profile.phone || '')}" pattern="[0-9+\-\s()]{7,20}"></label>
            <button class="btn" type="submit">Save profile</button>
          </form>
        </div>
        <div class="card"><div class="card-head"><h2>Change password</h2></div>
          <form id="password-form" class="stack" novalidate>
            <label class="field">New password<input name="newPassword" type="password" minlength="8" required></label>
            <label class="field">Confirm password<input name="confirm" type="password" minlength="8" required></label>
            <div class="field-error" id="password-error"></div>
            <button class="btn" type="submit">Update password</button>
          </form>
        </div>
      </div>
    </div>`);
  document.getElementById('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try {
      await API.patch('/admin/settings', {
        businessName: form.businessName.value.trim(), contactNumber: form.contactNumber.value.trim(),
        email: form.email.value.trim(), address: form.address.value.trim(), lowStockThreshold: Number(form.lowStockThreshold.value)
      });
      UI.toast('Business settings saved.', 'success');
    } catch (error) { UI.toast(error.message, 'error'); }
  });
  document.getElementById('owner-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try { await API.patch('/auth/profile', { fullName: form.fullName.value, phone: form.phone.value }); UI.toast('Profile saved.', 'success'); }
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
}
});
