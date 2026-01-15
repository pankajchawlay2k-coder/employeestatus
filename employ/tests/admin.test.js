const request = require('supertest');
const mongoose = require('mongoose');
let app, server;

beforeAll(async () => {
  const mod = require('../server');
  app = mod.app;
  server = mod.server;
  if (mongoose.connection.readyState !== 1) {
    await new Promise((resolve) => mongoose.connection.once('open', resolve));
  }

  // Ensure test email is not already present (sometimes leftover from previous runs)
  const User = require('../models/User');
  await User.deleteMany({ email: 'admin@example.com' });
});

afterAll(async () => {
  try { await mongoose.disconnect(); } catch (e) {}
  if (server && server.close) server.close();
});

describe('Admin endpoints', () => {
  const admin = { name: 'Admin', email: 'admin@example.com', password: 'adminpass' };
  let adminToken = null;
  let userId = null;

  test('create admin user and login', async () => {
    // register as admin (role set manually via model update)
    const reg = await request(app).post('/api/auth/register').send(admin).expect(200);
    const userIdCreated = reg.body.user.id;
    // promote to admin
    const User = require('../models/User');
    await User.findByIdAndUpdate(userIdCreated, { role: 'admin' });

    const login = await request(app).post('/api/auth/login').send({ email: admin.email, password: admin.password }).expect(200);
    adminToken = login.body.token;
    expect(adminToken).toBeTruthy();
  });

  test('list users (admin)', async () => {
    const res = await request(app).get('/api/admin/users').set('Authorization', 'Bearer ' + adminToken).expect(200);
    // legacy behavior returns array
    expect(Array.isArray(res.body)).toBe(true);
    const u = res.body.find(x => x.email === admin.email);
    expect(u).toBeTruthy();
    userId = u._id;
  });

  test('paginated users (admin)', async () => {
    const res = await request(app).get('/api/admin/users?page=1&limit=1').set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(res.body.users).toBeTruthy();
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
  });

  test('users summary (admin)', async () => {
    const res = await request(app).get('/api/admin/users/summary').set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    const u = res.body.find(x => x.userId.toString() === userId.toString());
    expect(u).toBeTruthy();
    expect(typeof u.activeSeconds).toBe('number');
  });

  test('get single user (admin)', async () => {
    const res = await request(app).get(`/api/admin/users/${userId}`).set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(res.body.user).toBeTruthy();
    expect(res.body.user.email).toBeDefined();
  });

  test('activity summary and export endpoints', async () => {
    // ensure endpoints return 200 even when no sessions exist
    await request(app).get(`/api/admin/activity/${userId}/summary`).set('Authorization', 'Bearer ' + adminToken).expect(200);
    const csv = await request(app).get(`/api/admin/activity/${userId}/export`).set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(csv.text).toContain('sessionId');

    // filtered export (no data but should respond)
    const csv2 = await request(app).get(`/api/admin/activity/${userId}/export?start=2000-01-01&end=2000-01-02`).set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(csv2.text).toContain('sessionId');
  });

  test('active users count (admin)', async () => {
    const res = await request(app).get('/api/admin/users/active').set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(res.body).toHaveProperty('activeCount');
    expect(typeof res.body.activeCount).toBe('number');
    expect(res.body.activeCount).toBeGreaterThanOrEqual(0);
  });
});