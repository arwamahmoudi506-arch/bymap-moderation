import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { City, Zone, User, Post, Report, AuditLog } from '../src/models/index.js';

// Small deterministic fixture on the separate test database.
// Never uses the development database.
export async function resetTestDb() {
  await Promise.all([
    City.deleteMany({}),
    Zone.deleteMany({}),
    User.deleteMany({}),
    Post.deleteMany({}),
    Report.deleteMany({})
  ]);
  // Bypass the append-only Mongoose hook only to reset the test database.
  await mongoose.connection.db.collection('auditlogs').deleteMany({});

  const [tunis, sfax] = await City.insertMany([{ name: 'Tunis' }, { name: 'Sfax' }]);
  const [lac, medina, centre] = await Zone.insertMany([
    { name: 'Lac', city: tunis._id },
    { name: 'Medina', city: tunis._id },
    { name: 'Centre-Ville', city: sfax._id }
  ]);

  const adminHash = await bcrypt.hash(env.adminPassword, 4);
  const moderatorHash = await bcrypt.hash(env.moderatorPassword, 4);
  const userHash = await bcrypt.hash('unknown-test-password', 4);

  const [admin, moderator, author, reporter] = await User.insertMany([
    { name: 'Admin', email: env.adminEmail.toLowerCase(), passwordHash: adminHash, role: 'admin', city: tunis._id },
    { name: 'Moderator', email: env.moderatorEmail.toLowerCase(), passwordHash: moderatorHash, role: 'moderator', city: tunis._id },
    { name: 'Author', email: 'author@test.demo', passwordHash: userHash, role: 'user', city: tunis._id },
    { name: 'Reporter', email: 'reporter@test.demo', passwordHash: userHash, role: 'user', city: sfax._id }
  ]);

  const now = Date.now();
  const HOUR = 3600000;
  const DAY = 24 * HOUR;
  const [postA, postB, postC] = await Post.insertMany([
    { title: 'Offer A', text: 'Text A', placeName: 'Cafe A', author: author._id, city: tunis._id, zone: lac._id, createdAt: new Date(now - 5 * DAY) },
    { title: 'Offer B', text: 'Text B', placeName: 'Cafe B', author: author._id, city: sfax._id, zone: centre._id, createdAt: new Date(now - 3 * DAY) },
    { title: 'Offer C', text: 'Text C', placeName: 'Cafe C', author: reporter._id, city: tunis._id, zone: medina._id, createdAt: new Date(now - 2 * DAY) }
  ]);

  // Two open reports on postA (to test close-all), one open on postB, one already handled on postC.
  await Report.insertMany([
    { post: postA._id, reporter: reporter._id, city: tunis._id, reason: 'spam', description: 'Report 1', status: 'open', createdAt: new Date(now - 4 * DAY) },
    { post: postA._id, reporter: reporter._id, city: tunis._id, reason: 'scam', description: 'Report 2', status: 'open', createdAt: new Date(now - 3 * DAY) },
    { post: postB._id, reporter: reporter._id, city: sfax._id, reason: 'hateful content', description: 'Report 3', status: 'open', createdAt: new Date(now - 2 * DAY) },
    {
      post: postC._id,
      reporter: reporter._id,
      city: tunis._id,
      reason: 'other',
      description: 'Report 4',
      status: 'handled',
      decision: 'dismiss',
      decisionReason: 'No violation',
      handledBy: moderator._id,
      handledAt: new Date(now - DAY),
      createdAt: new Date(now - 2 * DAY)
    }
  ]);

  await AuditLog.create({
    actor: moderator._id,
    actorEmail: moderator.email,
    action: 'DISMISS',
    targetType: 'report',
    targetId: '000000000000000000000000',
    before: { reportStatus: 'open' },
    after: { reportStatus: 'handled', decision: 'dismiss' }
  });

  return { cities: { tunis, sfax }, admin, moderator, author, reporter, posts: { postA, postB, postC } };
}

export async function login(request, app, email, password) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password });
  return res.body.token;
}
