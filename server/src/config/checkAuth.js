import { env } from './env.js';

const base = `http://127.0.0.1:${env.port}/api`;

async function post(path, body) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

async function get(path, token) {
  const res = await fetch(base + path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  return { status: res.status, data: await res.json() };
}

const adminLogin = await post('/auth/login', {
  email: env.adminEmail,
  password: env.adminPassword
});
console.log('Admin login:', adminLogin.status, adminLogin.data.user?.role);
console.log('Token received:', Boolean(adminLogin.data.token));

const moderatorLogin = await post('/auth/login', {
  email: env.moderatorEmail,
  password: env.moderatorPassword
});
console.log('Moderator login:', moderatorLogin.status, moderatorLogin.data.user?.role);

const badLogin = await post('/auth/login', {
  email: env.adminEmail,
  password: 'wrong-password'
});
console.log('Wrong password:', badLogin.status, badLogin.data.error);

const me = await get('/auth/me', adminLogin.data.token);
console.log('GET /auth/me:', me.status, me.data.user?.email);

const noToken = await get('/auth/me');
console.log('GET /auth/me without token:', noToken.status, noToken.data.error);

const badToken = await get('/auth/me', 'not-a-valid-token');
console.log('GET /auth/me with bad token:', badToken.status, badToken.data.error);
