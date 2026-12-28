import { env } from './env.js';

const base = `http://127.0.0.1:${env.port}/api`;

async function call(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

const login = async (email, password) =>
  (await call('/auth/login', { method: 'POST', body: { email, password } })).data.token;

const adminToken = await login(env.adminEmail, env.adminPassword);
const moderatorToken = await login(env.moderatorEmail, env.moderatorPassword);

const cities = await call('/cities', { token: adminToken });
console.log('GET /cities:', cities.status, cities.data.items?.length);

const queue = await call('/reports?status=open&page=1&limit=5', { token: moderatorToken });
const dates = queue.data.items?.map((r) => new Date(r.createdAt).getTime()) || [];
console.log(
  'GET /reports (open, oldest first):',
  queue.status,
  'items=', queue.data.items?.length,
  'total=', queue.data.total,
  'sorted=', dates.every((d, i) => i === 0 || dates[i - 1] <= d)
);

const injection = await call('/reports?status[$ne]=handled', { token: moderatorToken });
console.log('Reject query injection:', injection.status, injection.data.error);

const firstId = queue.data.items[0]._id;
const detail = await call(`/reports/${firstId}`, { token: moderatorToken });
console.log('GET /reports/:id:', detail.status, 'has post=', Boolean(detail.data.post?.title));

const modSuspend = await call(`/reports/${firstId}/decision`, {
  method: 'POST',
  token: moderatorToken,
  body: { decision: 'suspend_author', reason: 'Trying to suspend as moderator' }
});
console.log('Moderator suspend:', modSuspend.status, modSuspend.data.error);

const modAudit = await call('/audit', { token: moderatorToken });
console.log('Moderator GET /audit:', modAudit.status, modAudit.data.error);

const postAudit = await call('/audit', { method: 'POST', token: adminToken, body: {} });
console.log('POST /audit (append-only):', postAudit.status, postAudit.data.error);

const decision = await call(`/reports/${firstId}/decision`, {
  method: 'POST',
  token: moderatorToken,
  body: { decision: 'dismiss', reason: 'Checked the post, no violation.' }
});
console.log('Moderator dismiss:', decision.status, 'closedReports=', decision.data.closedReports);

const again = await call(`/reports/${firstId}/decision`, {
  method: 'POST',
  token: adminToken,
  body: { decision: 'dismiss', reason: 'Second attempt' }
});
console.log('Decide closed report again:', again.status, again.data.error);

// Verify that one decision closes every open report on the same post.
const allOpen = await call('/reports?status=open&limit=100', { token: adminToken });
const byPost = new Map();
for (const r of allOpen.data.items || []) {
  byPost.set(String(r.post._id || r.post), (byPost.get(String(r.post._id || r.post)) || 0) + 1);
}
const duplicatePostId = [...byPost.entries()].find(([, n]) => n > 1)?.[0];
const dupReport = allOpen.data.items.find(
  (r) => String(r.post._id || r.post) === duplicatePostId
);
const closeAll = await call(`/reports/${dupReport._id}/decision`, {
  method: 'POST',
  token: moderatorToken,
  body: { decision: 'remove_post', reason: 'Duplicate reports on same offer.' }
});
console.log('Decision on post with duplicates:', closeAll.status, 'closedReports=', closeAll.data.closedReports);

const adminAudit = await call('/audit?limit=3', { token: adminToken });
console.log('Admin GET /audit:', adminAudit.status, 'items=', adminAudit.data.items?.length);

const stats = await call('/stats', { token: adminToken });
console.log(
  'GET /stats:',
  stats.status,
  'timezone=', stats.data.timezone,
  'days=', stats.data.days?.length,
  'cities=', stats.data.cities?.length,
  'avgHandlingHours=', stats.data.totals?.avgHandlingHours
);
