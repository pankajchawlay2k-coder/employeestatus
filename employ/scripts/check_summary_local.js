const request = require('supertest');
(async () => {
  const mod = require('../server');
  const app = mod.app;
  try {
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@local.test', password: 'adminpass' });
    console.log('login status', login.status, 'body', login.body);
    const token = login.body && login.body.token;
    if (!token) return console.error('No token');
    const res = await request(app).get('/api/admin/users/summary').set('Authorization', 'Bearer ' + token);
    console.log('summary status', res.status, JSON.stringify(res.body, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    // attempt to shut down server if it was started
    try { const s = require('../server').server; if (s && s.close) s.close(); } catch (e) {}
  }
})();
