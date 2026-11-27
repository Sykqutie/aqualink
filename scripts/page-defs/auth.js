'use strict';

function loginHtml(role, title, subtitle, accent) {
  return `<div class="auth-page">
    <div class="auth-card">
      <div class="auth-brand"><div class="mark">💧</div><div><h1>AquaLink</h1><p>${subtitle}</p></div></div>
      <h2 style="margin:0 0 6px">${title}</h2>
      <p class="muted small mb-2">Use your ${role} account to continue.</p>
      <form id="login-form" novalidate>
        <div class="stack">
          <label class="field">Email address<input name="email" type="email" autocomplete="username" required placeholder="you@example.com"></label>
          <label class="field">Password<input name="password" type="password" autocomplete="current-password" required placeholder="Your password"></label>
          <div class="field-error" id="login-error"></div>
          <button class="btn primary block" type="submit">Sign in</button>
        </div>
      </form>
      <div class="role-switch">
        <a href="/customer/login.html" class="${role === 'customer' ? 'active' : ''}">Customer</a>
        <a href="/rider/login.html" class="${role === 'rider' ? 'active' : ''}">Rider</a>
        <a href="/owner/login.html" class="${role === 'owner' ? 'active' : ''}">Owner</a>
      </div>
      ${role === 'customer' ? '<div class="auth-switch">New here? <a href="/customer/register.html">Create a customer account</a></div>' : ''}
      ${role === 'owner' ? '<div class="auth-switch">Setting up? <a href="/owner/register.html">Create the owner account</a></div>' : ''}
      <div class="auth-switch"><a href="/index.html">← Back to portal</a></div>
    </div>
  </div>`;
}

const registerHtml = `<div class="auth-page">
  <div class="auth-card" style="width:min(560px,100%)">
    <div class="auth-brand"><div class="mark">💧</div><div><h1>AquaLink</h1><p>Customer registration</p></div></div>
    <h2 style="margin:0 0 6px">Create your account</h2>
    <p class="muted small mb-2">All fields are required. Your data is stored securely in the AquaLink database.</p>
    <form id="register-form" novalidate>
      <div class="form-grid">
        <label class="field full">Full name<input name="fullName" required minlength="2" maxlength="120" autocomplete="name"></label>
        <label class="field">Email address<input name="email" type="email" required autocomplete="email"></label>
        <label class="field">Contact number<input name="phone" required pattern="[0-9+\\-\\s()]{7,20}" autocomplete="tel"></label>
        <label class="field full">Delivery address<textarea name="address" required minlength="5" maxlength="300"></textarea></label>
        <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
        <label class="field">Confirm password<input name="confirmPassword" type="password" required minlength="8" autocomplete="new-password"></label>
      </div>
      <div class="field-error" id="register-error"></div>
      <button class="btn primary block mt-2" type="submit">Create account</button>
    </form>
    <div class="auth-switch">Already registered? <a href="/customer/login.html">Sign in</a></div>
    <div class="auth-switch"><a href="/index.html">← Back to portal</a></div>
  </div>
</div>`;

const loginScript = (role) => `App.bootAuth('${role}'); App.bindLogin('${role}', 'login-form', 'login-error');`;

const registerScript = `
App.bootAuth('customer');
document.getElementById('register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const error = document.getElementById('register-error');
  error.textContent = '';
  if (form.password.value !== form.confirmPassword.value) {
    error.textContent = 'Passwords do not match.'; return;
  }
  const button = form.querySelector('[type=submit]'); button.disabled = true;
  try {
    await API.post('/auth/register', {
      fullName: form.fullName.value.trim(), email: form.email.value.trim(),
      phone: form.phone.value.trim(), address: form.address.value.trim(),
      password: form.password.value
    });
    UI.toast('Account created. Welcome to AquaLink!', 'success');
    window.location.replace('/customer/dashboard.html');
  } catch (err) {
    error.textContent = err.message;
  } finally { button.disabled = false; }
});
`;

const ownerRegisterHtml = `<div class="auth-page">
  <div class="auth-card" style="width:min(560px,100%)">
    <div class="auth-brand"><div class="mark">💧</div><div><h1>AquaLink</h1><p>Owner account setup</p></div></div>
    <h2 style="margin:0 0 6px">Create the owner account</h2>
    <p class="muted small mb-2">Only the first owner can be created here. You need the bootstrap code set by the administrator.</p>
    <form id="owner-register-form" novalidate>
      <div class="form-grid">
        <label class="field full">Full name<input name="fullName" required minlength="2" maxlength="120" autocomplete="name"></label>
        <label class="field">Email address<input name="email" type="email" required autocomplete="email"></label>
        <label class="field">Contact number<input name="phone" required pattern="[0-9+\\-\\s()]{7,20}" autocomplete="tel"></label>
        <label class="field full">Business address<textarea name="address" required minlength="5" maxlength="300"></textarea></label>
        <label class="field full">Owner bootstrap code<input name="bootstrapCode" required minlength="4" maxlength="200" autocomplete="off" placeholder="Ask the administrator"></label>
        <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
        <label class="field">Confirm password<input name="confirmPassword" type="password" required minlength="8" autocomplete="new-password"></label>
      </div>
      <div class="field-error" id="owner-register-error"></div>
      <button class="btn primary block mt-2" type="submit">Create owner account</button>
    </form>
    <div class="auth-switch">Already have an account? <a href="/owner/login.html">Sign in</a></div>
    <div class="auth-switch"><a href="/index.html">← Back to portal</a></div>
  </div>
</div>`;

const ownerRegisterScript = `
App.bootAuth('owner');
document.getElementById('owner-register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const error = document.getElementById('owner-register-error');
  error.textContent = '';
  if (form.password.value !== form.confirmPassword.value) {
    error.textContent = 'Passwords do not match.'; return;
  }
  const button = form.querySelector('[type=submit]'); button.disabled = true;
  try {
    await API.post('/auth/register-owner', {
      fullName: form.fullName.value.trim(), email: form.email.value.trim(),
      phone: form.phone.value.trim(), address: form.address.value.trim(),
      bootstrapCode: form.bootstrapCode.value.trim(), password: form.password.value
    });
    UI.toast('Owner account created. Welcome to AquaLink!', 'success');
    window.location.replace('/owner/dashboard.html');
  } catch (err) {
    error.textContent = err.message;
  } finally { button.disabled = false; }
});
`;

module.exports = {
  pages: {
    'customer/login': { title: 'Customer Sign In', body: loginHtml('customer', 'Welcome back', 'Customer portal', 'primary'), script: loginScript('customer') },
    'customer/register': { title: 'Create Account', body: registerHtml, script: registerScript },
    'rider/login': { title: 'Rider Sign In', body: loginHtml('rider', 'Rider sign in', 'Delivery partner portal', 'teal'), script: loginScript('rider') },
    'owner/login': { title: 'Owner Sign In', body: loginHtml('owner', 'Owner sign in', 'Business management console', 'primary'), script: loginScript('owner') },
    'owner/register': { title: 'Create Owner Account', body: ownerRegisterHtml, script: ownerRegisterScript }
  }
};
