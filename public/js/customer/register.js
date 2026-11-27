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
