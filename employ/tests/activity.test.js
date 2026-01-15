const request = require('supertest');
const mongoose = require('mongoose');
let app, server;

const { MongoMemoryServer } = require('mongodb-memory-server');
let mongod;

beforeAll(async () => {
  if (!process.env.MONGO_URI) {
    mongod = await MongoMemoryServer.create();
    process.env.MONGO_URI = mongod.getUri();
  }

  const mod = require('../server');
  app = mod.app;
  server = mod.server;

  if (mongoose.connection.readyState !== 1) {
    await new Promise((resolve) => mongoose.connection.once('open', resolve));
  }
});

afterAll(async () => {
  try { await mongoose.disconnect(); } catch (e) {}
  if (server && server.close) server.close();
  if (mongod) await mongod.stop();
});

describe('Activity flows', () => {
  const user = { name: 'Activity User', email: 'act@example.com', password: 'mypassword' };
  let token = null;
  let sessionId = null;

  test('register and login', async () => {
    await request(app).post('/api/auth/register').send(user).expect(200);
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password }).expect(200);
    token = res.body.token;
    expect(token).toBeTruthy();
  });

  test('start session', async () => {
    const res = await request(app).post('/api/activity/session/start').set('Authorization', 'Bearer ' + token).expect(200);
    expect(res.body.sessionId).toBeTruthy();
    sessionId = res.body.sessionId;
  });

  test('ping session', async () => {
    const res = await request(app).post('/api/activity/session/ping').set('Authorization', 'Bearer ' + token).send({ sessionId, isActive: true, isFaceDetected: true }).expect(200);
    expect(res.body.sessionId).toBeTruthy();
  });

  test('end session', async () => {
    const res = await request(app).post('/api/activity/session/end').set('Authorization', 'Bearer ' + token).send({ sessionId }).expect(200);
    expect(res.body.message).toBeTruthy();
  });
});