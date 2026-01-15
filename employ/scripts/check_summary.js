const http = require('http');

function req(options, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); } catch (e) { resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

(async () => {
  try {
    const login = await req({ hostname: '127.0.0.1', port: 4000, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } }, { email: 'admin@local.test', password: 'adminpass' });
    console.log('login status', login.status);
    console.log('login body', login.body);
    const token = login.body && login.body.token;
    if (!token) return console.error('No token received');

    const summary = await req({ hostname: '127.0.0.1', port: 4000, path: '/api/admin/users/summary', method: 'GET', headers: { 'Authorization': 'Bearer ' + token } });
    console.log('summary status', summary.status);
    console.log(JSON.stringify(summary.body, null, 2));
  } catch (err) {
    console.error('Error:', err);
  }
})();
