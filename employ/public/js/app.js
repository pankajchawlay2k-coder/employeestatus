// Basic auth flows for demo
async function postJson(url, data) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  return res.json();
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const res = await postJson('/api/auth/login', { email, password });
  if (res.token) {
    localStorage.setItem('token', res.token);
    // Redirect admins to admin page, others to dashboard
    if (res.user && res.user.role === 'admin') {
      window.location.href = '/admin.html';
    } else {
      window.location.href = '/dashboard.html';
    }
  } else {
    alert(res.message || 'Login failed');
  }
});

document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('reg-name').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;
  const age = parseInt(document.getElementById('reg-age').value || '0', 10) || undefined;
  const department = document.getElementById('reg-department').value || undefined;
  const position = document.getElementById('reg-position').value || undefined;
  const res = await postJson('/api/auth/register', { name, email, password, age, department, position });
  if (res.token) {
    localStorage.setItem('token', res.token);
    window.location.href = '/dashboard.html';
  } else {
    alert(res.message || 'Register failed');
  }
});

// Forgot password flow (UI & submit)
const forgotLink = document.getElementById('forgot-link');
const forgotForm = document.getElementById('forgot-form');
const loginForm = document.getElementById('login-form');

forgotLink.addEventListener('click', (e) => {
  e.preventDefault();
  loginForm.style.display = 'none';
  forgotForm.style.display = 'block';
});

forgotForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('forgot-email').value;
  const res = await postJson('/api/auth/forgot', { email });
  alert(res.message || 'If that email is registered, you will receive a reset link.');
  // Reset UI
  forgotForm.style.display = 'none';
  loginForm.style.display = 'block';
  document.getElementById('forgot-email').value = '';
});