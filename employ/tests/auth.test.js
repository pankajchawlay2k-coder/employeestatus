const request = require('supertest');
let app, server;
const mongoose = require('mongoose');

const { MongoMemoryServer } = require('mongodb-memory-server');
let mongod;

beforeAll(async () => {
  // start in-memory mongo if not already provided
  if (!process.env.MONGO_URI) {
    mongod = await MongoMemoryServer.create();
    process.env.MONGO_URI = mongod.getUri();
  }

  const mod = require('../server');
  app = mod.app;
  server = mod.server;

  // wait for mongoose connection
  if (mongoose.connection.readyState !== 1) {
    await new Promise((resolve) => mongoose.connection.once('open', resolve));
  }
});

afterAll(async () => {
  try {
    await mongoose.disconnect();
  } catch (e) {}
  if (server && server.close) server.close();
  if (mongod) await mongod.stop();
});

afterAll(async () => {
  try {
    await mongoose.disconnect();
  } catch (e) {}
  if (server && server.close) server.close();
});

describe('Auth flows', () => {
  const user = { name: 'Test User', email: 'test@example.com', password: 'password123' };

  test('register -> returns token and user', async () => {
    const res = await request(app).post('/api/auth/register').send(user).expect(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe(user.email);
  });

  test('login -> returns token', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password }).expect(200);
    expect(res.body.token).toBeTruthy();
  });

  test('validation: register without required fields -> 400', async () => {
    await request(app).post('/api/auth/register').send({ name: 'X' }).expect(400);
    await request(app).post('/api/auth/register').send({ email: 'a@b.c' }).expect(400);
    await request(app).post('/api/auth/register').send({ name: 'A', email: 'a@b.c' }).expect(400);
  });

  test('validation: login missing fields -> 400', async () => {
    await request(app).post('/api/auth/login').send({ email: user.email }).expect(400);
    await request(app).post('/api/auth/login').send({ password: user.password }).expect(400);
  });

  test('protected route without token -> 401', async () => {
    await request(app).get('/api/dashboard/me').expect(401);
  });

  test('protected route with token -> returns me', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password }).expect(200);
    const token = login.body.token;
    const res = await request(app).get('/api/dashboard/me').set('Authorization', 'Bearer ' + token).expect(200);
    expect(res.body.user.email).toBe(user.email);
  });

  test('forgot + reset password -> token created and login with new password works', async () => {
    const User = require('../models/User');

    // request reset
    const forgot = await request(app).post('/api/auth/forgot').send({ email: user.email }).expect(200);
    expect(forgot.body.message).toBeTruthy();

    const u = await User.findOne({ email: user.email });
    expect(u.resetPasswordToken).toBeTruthy();

    // reset
    const newPass = 'newpassword123';
    await request(app).post('/api/auth/reset').send({ token: u.resetPasswordToken, password: newPass }).expect(200);

    // Try logging in with new password
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: newPass }).expect(200);
    expect(login.body.token).toBeTruthy();
  });
});