import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { env } from '../src/config/env.js';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { AuditLog, Report, Post, User } from '../src/models/index.js';
import { resetTestDb, login } from './helpers.js';

const app = createApp();
let fixture;

beforeAll(async () => {
  // Safety: never run the test suite against the development database.
  if (env.mongoTestUri === env.mongoUri || !env.mongoTestUri.includes('test')) {
    throw new Error('MONGO_TEST_URI must be a separate test database');
  }
  await connectDb(env.mongoTestUri);
});

beforeEach(async () => {
  fixture = await resetTestDb();
});

afterAll(async () => {
  await disconnectDb();
});

describe('Authentication', () => {
  it('logs in with hashed passwords and returns a JWT', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: env.adminEmail, password: env.adminPassword });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('admin');

    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: env.adminEmail, password: 'wrong' });
    expect(bad.status).toBe(401);
  });
});

describe('Reports list and detail', () => {
  it('lists reports oldest first with filters and pagination', async () => {
    const token = await login(request, app, env.moderatorEmail, env.moderatorPassword);

    const list = await request(app)
      .get('/api/reports?status=open')
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(3);
    const times = list.body.items.map((r) => new Date(r.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));

    const filtered = await request(app)
      .get(`/api/reports?status=open&reason=spam&city=${fixture.cities.tunis._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);

    const paged = await request(app)
      .get('/api/reports?status=open&page=2&limit=2')
      .set('Authorization', `Bearer ${token}`);
    expect(paged.body.items).toHaveLength(1);
    expect(paged.body.totalPages).toBe(2);
  });

  it('returns a report with its post and author', async () => {
    const token = await login(request, app, env.moderatorEmail, env.moderatorPassword);
    const report = await Report.findOne({ status: 'open' });
    const res = await request(app)
      .get(`/api/reports/${report._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.post.title).toBe('Offer A');
    expect(res.body.post.author.name).toBe('Author');
  });

  it('rejects query injection and missing written reason', async () => {
    const token = await login(request, app, env.moderatorEmail, env.moderatorPassword);

    const injection = await request(app)
      .get('/api/reports?status[$ne]=handled')
      .set('Authorization', `Bearer ${token}`);
    expect(injection.status).toBe(400);

    const badCity = await request(app)
      .get('/api/reports?city=not-an-id')
      .set('Authorization', `Bearer ${token}`);
    expect(badCity.status).toBe(400);

    const report = await Report.findOne({ status: 'open' });
    const noReason = await request(app)
      .post(`/api/reports/${report._id}/decision`)
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'dismiss', reason: '   ' });
    expect(noReason.status).toBe(400);
  });
});

describe('Permissions', () => {
  it('forbids moderator from suspending or reading the audit log', async () => {
    const moderatorToken = await login(request, app, env.moderatorEmail, env.moderatorPassword);
    const report = await Report.findOne({ status: 'open' });

    const suspend = await request(app)
      .post(`/api/reports/${report._id}/decision`)
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ decision: 'suspend_author', reason: 'Not allowed' });
    expect(suspend.status).toBe(403);

    const audit = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${moderatorToken}`);
    expect(audit.status).toBe(403);

    const plainUserToken = await login(request, app, 'author@test.demo', 'unknown-test-password');
    const userDecision = await request(app)
      .post(`/api/reports/${report._id}/decision`)
      .set('Authorization', `Bearer ${plainUserToken}`)
      .send({ decision: 'dismiss', reason: 'Not staff' });
    expect(userDecision.status).toBe(403);
  });

  it('allows admin to suspend an author', async () => {
    const adminToken = await login(request, app, env.adminEmail, env.adminPassword);
    const report = await Report.findOne({ status: 'open' });

    const res = await request(app)
      .post(`/api/reports/${report._id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'suspend_author', reason: 'Serious repeated violation' });
    expect(res.status).toBe(200);
    expect(res.body.author.status).toBe('suspended');
    expect((await User.findById(fixture.author._id)).status).toBe('suspended');
    expect(await AuditLog.countDocuments({ action: 'SUSPEND_AUTHOR' })).toBe(1);
  });
});

describe('Decisions and audit log', () => {
  it('closes all open reports on the same post and logs before/after', async () => {
    const moderatorToken = await login(request, app, env.moderatorEmail, env.moderatorPassword);
    const report = await Report.findOne({ post: fixture.posts.postA._id, reason: 'spam' });

    const res = await request(app)
      .post(`/api/reports/${report._id}/decision`)
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ decision: 'remove_post', reason: 'Removed after review' });
    expect(res.status).toBe(200);
    expect(res.body.closedReports).toBe(2);

    const openOnPost = await Report.countDocuments({ post: fixture.posts.postA._id, status: 'open' });
    expect(openOnPost).toBe(0);
    expect((await Post.findById(fixture.posts.postA._id)).status).toBe('removed');

    const adminToken = await login(request, app, env.adminEmail, env.adminPassword);
    const audit = await request(app)
      .get('/api/audit?action=REMOVE_POST')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(audit.status).toBe(200);
    expect(audit.body.items).toHaveLength(1);
    expect(audit.body.items[0].before.postStatus).toBe('active');
    expect(audit.body.items[0].after.postStatus).toBe('removed');
  });

  it('rejects a second decision on a closed report', async () => {
    const moderatorToken = await login(request, app, env.moderatorEmail, env.moderatorPassword);
    const report = await Report.findOne({ status: 'handled' });
    const res = await request(app)
      .post(`/api/reports/${report._id}/decision`)
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ decision: 'dismiss', reason: 'Second try' });
    expect(res.status).toBe(409);
  });

  it('keeps the audit log append-only through the API and model', async () => {
    const adminToken = await login(request, app, env.adminEmail, env.adminPassword);
    for (const method of ['post', 'patch', 'delete']) {
      const res = await request(app)[method]('/api/audit')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    }
    await expect(AuditLog.deleteMany({})).rejects.toThrow('append-only');
  });
});

describe('Statistics', () => {
  it('returns Africa/Tunis daily and per-city stats with average handling time', async () => {
    const adminToken = await login(request, app, env.adminEmail, env.adminPassword);
    const res = await request(app)
      .get('/api/stats?days=7')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.timezone).toBe('Africa/Tunis');
    expect(res.body.days).toHaveLength(7);
    expect(res.body.cities).toHaveLength(2);
    expect(res.body.totals.received).toBe(4);
    expect(res.body.totals.handled).toBe(1);
    expect(res.body.totals.avgHandlingHours).toBeGreaterThan(0);
  });
});
