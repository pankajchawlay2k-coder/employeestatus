// e2e-local.js - run end-to-end flows using supertest and the in-process app (no network binding required)
const request = require('supertest');
const { app } = require('../server');

async function main() {
  console.log('Starting local E2E (in-process)...');

  const emp = { name: 'LocalEmp', email: 'local-emp@example.com', password: 'password' };
  let res = await request(app).post('/api/auth/register').send(emp);
  console.log('register employee:', res.status, res.body.user?.email);
  const empToken = res.body.token;
  const empId = res.body.user?.id;

  const admin = { name: 'LocalAdmin', email: 'local-admin@example.com', password: 'password' };
  res = await request(app).post('/api/auth/register').send(admin);
  console.log('register admin:', res.status, res.body.user?.email);
  const adminId = res.body.user?.id;

  // promote to admin directly
  const User = require('../models/User');
  await User.findByIdAndUpdate(adminId, { role: 'admin' });

  res = await request(app).post('/api/auth/login').send({ email: admin.email, password: 'password' });
  const adminToken = res.body.token;
  console.log('admin login token:', !!adminToken);

  // employee start session
  res = await request(app).post('/api/activity/session/start').set('Authorization', 'Bearer ' + empToken);
  console.log('start session status:', res.status, res.body.sessionId ? 'sessionId=' + res.body.sessionId : 'no session');
  const sessionId = res.body.sessionId;

  // ping
  res = await request(app).post('/api/activity/session/ping').set('Authorization', 'Bearer ' + empToken).send({ sessionId, isActive: true, isFaceDetected: true });
  console.log('ping status:', res.status, res.body);

  // admin list users
  res = await request(app).get('/api/admin/users').set('Authorization', 'Bearer ' + adminToken);
  console.log('admin users count:', Array.isArray(res.body) ? res.body.length : Object.keys(res.body).length);

  // admin summary
  res = await request(app).get(`/api/admin/activity/${empId}/summary`).set('Authorization', 'Bearer ' + adminToken);
  console.log('summary status:', res.status, res.body?.labels?.length || 0);

  console.log('Local E2E complete.');
}

main().catch(e => { console.error('E2E local error:', e); process.exit(1); });