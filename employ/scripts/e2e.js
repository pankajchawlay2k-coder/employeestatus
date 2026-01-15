// Simple E2E script using fetch (Node 18+)
const base = 'http://localhost:4000';

async function req(path, opts = {}) {
  const res = await fetch(base + path, opts);
  const text = await res.text();
  try { return { status: res.status, body: JSON.parse(text) }; } catch (e) { return { status: res.status, text }; }
}

async function main() {
  console.log('Starting E2E run...');

  // 1) Register employee
  const emp = { name: 'E2E Employee', email: 'e2e-emp@example.com', password: 'password' };
  let r = await req('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(emp) });
  console.log('register employee:', r.status, r.body || r.text);
  const empToken = r.body && r.body.token;
  const empId = r.body && r.body.user && r.body.user.id;

  // 2) Register admin
  const admin = { name: 'E2E Admin', email: 'e2e-admin@example.com', password: 'password' };
  r = await req('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(admin) });
  console.log('register admin:', r.status, r.body || r.text);
  const adminId = r.body && r.body.user && r.body.user.id;

  // 3) Promote admin by directly using mongoose model
  try {
    const User = require('../models/User');
    await User.findByIdAndUpdate(adminId, { role: 'admin' });
    console.log('promoted admin id', adminId);
  } catch (e) {
    console.error('Error promoting admin (ensure server has DB connection):', e.message);
  }

  // 4) Login admin to get token
  r = await req('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: admin.email, password: 'password' }) });
  console.log('admin login:', r.status, r.body || r.text);
  const adminToken = r.body && r.body.token;

  // 5) Employee starts session
  r = await req('/api/activity/session/start', { method: 'POST', headers: { 'Authorization': 'Bearer ' + empToken } });
  console.log('start session:', r.status, r.body || r.text);
  const sessionId = r.body && r.body.sessionId;

  // 6) Employee sends ping
  r = await req('/api/activity/session/ping', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + empToken }, body: JSON.stringify({ sessionId, isActive: true, isFaceDetected: true }) });
  console.log('ping:', r.status, r.body || r.text);

  // 7) As admin, list users and check currentStatus
  r = await req('/api/admin/users', { headers: { 'Authorization': 'Bearer ' + adminToken } });
  console.log('admin users:', r.status, r.body ? r.body.map(u => ({ id: u._id, email: u.email, status: u.currentStatus })) : r.text);

  // 8) As admin, get activity for employee
  r = await req(`/api/admin/activity/${empId}`, { headers: { 'Authorization': 'Bearer ' + adminToken } });
  console.log('activity sessions for employee:', r.status, Array.isArray(r.body) ? r.body.length : r.text);

  console.log('E2E run complete.');
}

main().catch(e => { console.error('E2E script error:', e); process.exit(1); });