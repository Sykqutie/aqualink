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
