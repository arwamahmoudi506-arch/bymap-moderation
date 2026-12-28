import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import {
  City,
  Zone,
  User,
  Post,
  Report,
  AuditLog,
  REPORT_REASONS
} from './models/index.js';

// Fixed seed = reproducible synthetic data for the demo and the interview.
function makeRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = makeRandom(202701);
const pick = (list) => list[Math.floor(rand() * list.length)];
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const CITY_NAMES = ['Tunis', 'Sidi Bouzid', 'Sfax'];
const ZONE_NAMES = [
  'Lac', 'Medina', 'Manar', 'Berges du Lac',
  'Centre-Ville', 'Cité Ennasr', 'Zone Nord', 'Zone Sud',
  'Route de Tunis', 'Sidi Mansour', 'Cité El Amal', 'Place Thyna'
];
const PLACES = [
  'Café El Medina', 'Boulangerie du Coin', 'Marché Central', 'Librairie Al Amal',
  'Pharmacie du Lac', 'Restaurant Les Jasmins', 'Salon de Thé Sidi Bouzid',
  'Supérette El Fath', 'Boutique Sfax Centre', 'Atelier Auto_du_Sud'
];

// Decisions used for already-handled seed reports.
const HANDLED_CASES = [
  { decision: 'dismiss', action: 'DISMISS', reason: 'No violation found after review.' },
  { decision: 'remove_post', action: 'REMOVE_POST', reason: 'Post violates community rules.' },
  { decision: 'warn_author', action: 'WARN_AUTHOR', reason: 'Official warning sent to the author.' },
  { decision: 'suspend_author', action: 'SUSPEND_AUTHOR', reason: 'Repeated serious violations.' }
];

async function seed() {
  if (!env.adminPassword || !env.moderatorPassword || !env.jwtSecret) {
    throw new Error('Missing ADMIN_PASSWORD, MODERATOR_PASSWORD or JWT_SECRET in server/.env');
  }

  await connectDb(env.mongoUri);

  // Seed-only reset. The API never exposes delete routes.
  await Promise.all([
    City.deleteMany({}),
    Zone.deleteMany({}),
    User.deleteMany({}),
    Post.deleteMany({}),
    Report.deleteMany({})
  ]);
  await mongooseCollectionDeleteMany('auditlogs');
  console.log('Cleared existing collections.');

  // 1) Cities (3)
  const cities = await City.insertMany(CITY_NAMES.map((name) => ({ name })));

  // 2) Zones (12 = 4 per city)
  const zoneDocs = [];
  for (const city of cities) {
    for (let i = 0; i < 4; i++) {
      zoneDocs.push({ name: ZONE_NAMES[zoneDocs.length], city: city._id });
    }
  }
  const zones = await Zone.insertMany(zoneDocs);
  const zonesByCity = new Map(
    cities.map((city) => [
      city._id.toString(),
      zones.filter((z) => z.city.toString() === city._id.toString())
    ])
  );

  // 3) Users (50): 1 admin + 1 moderator from .env, 48 regular synthetic users.
  const adminHash = await bcrypt.hash(env.adminPassword, 10);
  const moderatorHash = await bcrypt.hash(env.moderatorPassword, 10);
  // Regular demo users get an unknown random password: they cannot be used to log in.
  const randomHashes = await Promise.all(
    Array.from({ length: 48 }, () => bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10))
  );

  const userDocs = [
    {
      name: 'Demo Admin',
      email: env.adminEmail.toLowerCase(),
      passwordHash: adminHash,
      role: 'admin',
      city: cities[0]._id,
      status: 'active'
    },
    {
      name: 'Demo Moderator',
      email: env.moderatorEmail.toLowerCase(),
      passwordHash: moderatorHash,
      role: 'moderator',
      city: cities[1]._id,
      status: 'active'
    }
  ];
  for (let i = 1; i <= 48; i++) {
    const city = cities[i % cities.length];
    userDocs.push({
      name: `Synthetic User ${String(i).padStart(2, '0')}`,
      email: `user${String(i).padStart(2, '0')}@bymap.demo`,
      passwordHash: randomHashes[i - 1],
      role: 'user',
      city: city._id,
      status: 'active'
    });
  }
  const users = await User.insertMany(userDocs);
  const regularUsers = users.filter((u) => u.role === 'user');
  const admin = users[0];
  const moderator = users[1];

  // 4) Posts (200) spread over the last 30 days.
  const now = Date.now();
  const postDocs = [];
  for (let i = 0; i < 200; i++) {
    const city = cities[i % cities.length];
    const cityZones = zonesByCity.get(city._id.toString());
    const cityUsers = regularUsers.filter((u) => u.city.toString() === city._id.toString());
    const daysAgo = i % 30;
    const hoursAgo = (i * 7) % 24;
    postDocs.push({
      title: `Local offer ${i + 1} in ${city.name}`,
      text: `Synthetic post #${i + 1}: a place, an offer and a short description for demo data.`,
      placeName: PLACES[i % PLACES.length],
      author: pick(cityUsers)._id,
      city: city._id,
      zone: cityZones[i % cityZones.length]._id,
      status: 'active',
      createdAt: new Date(now - daysAgo * DAY - hoursAgo * HOUR)
    });
  }
  const posts = await Post.insertMany(postDocs);

  // 5) Reports (60) spread over the same 30 days.
  // First 6 reports are open duplicates on 3 posts, to show the "close all" rule.
  const reportDocs = [];
  const duplicatePosts = [posts[0], posts[1], posts[2]];
  for (let i = 0; i < 6; i++) {
    const post = duplicatePosts[i % 3];
    reportDocs.push({
      post: post._id,
      reporter: regularUsers[(i + 10) % regularUsers.length]._id,
      city: post.city,
      reason: REPORT_REASONS[i % REPORT_REASONS.length],
      description: `Duplicate open report #${i + 1} on the same post.`,
      status: 'open'
    });
  }
  for (let i = 6; i < 60; i++) {
    const post = posts[(i * 3) % posts.length];
    const createdAt = new Date(
      Math.min(now - 2 * HOUR, post.createdAt.getTime() + ((i % 6) + 1) * HOUR)
    );
    reportDocs.push({
      post: post._id,
      reporter: regularUsers[(i + 10) % regularUsers.length]._id,
      city: post.city,
      reason: REPORT_REASONS[i % REPORT_REASONS.length],
      description: `Synthetic report #${i + 1} for testing the moderation queue.`,
      status: 'open',
      createdAt
    });
  }
  const reports = await Report.insertMany(reportDocs);

  // 6) Handle half of the reports and write matching audit entries.
  const auditDocs = [
    {
      actor: admin._id,
      actorEmail: admin.email,
      action: 'LOGIN',
      targetType: 'session',
      targetId: '',
      before: { authenticated: false },
      after: { authenticated: true, role: 'admin' },
      createdAt: new Date(now - 30 * DAY)
    },
    {
      actor: moderator._id,
      actorEmail: moderator.email,
      action: 'LOGIN',
      targetType: 'session',
      targetId: '',
      before: { authenticated: false },
      after: { authenticated: true, role: 'moderator' },
      createdAt: new Date(now - 30 * DAY + HOUR)
    }
  ];

  const postById = new Map(posts.map((p) => [p._id.toString(), p]));
  const userById = new Map(users.map((u) => [u._id.toString(), u]));
  let handledCount = 0;

  let handledIndex = 0;
  for (let i = 6; i < reports.length; i += 2) {
    const report = reports[i];
    const post = postById.get(report.post.toString());
    const author = userById.get(post.author.toString());
    const details = HANDLED_CASES[handledIndex % HANDLED_CASES.length];
    handledIndex++;
    // Only admin may suspend, so use admin for that action.
    const actor = details.decision === 'suspend_author' ? admin : moderator;

    const before = {
      reportStatus: report.status,
      postStatus: post.status,
      authorStatus: author.status
    };

    if (details.decision === 'remove_post') post.status = 'removed';
    if (details.decision === 'warn_author' && author.status === 'active') {
      author.status = 'warned';
    }
    if (details.decision === 'suspend_author') author.status = 'suspended';

    const handledAt = new Date(
      Math.min(now - 60 * 1000, report.createdAt.getTime() + (2 + (i % 12)) * HOUR)
    );

    await Report.updateOne(
      { _id: report._id },
      {
        $set: {
          status: 'handled',
          decision: details.decision,
          decisionReason: details.reason,
          handledBy: actor._id,
          handledAt
        }
      },
      { timestamps: false }
    );

    auditDocs.push({
      actor: actor._id,
      actorEmail: actor.email,
      action: details.action,
      targetType: 'report',
      targetId: report._id.toString(),
      before,
      after: {
        reportStatus: 'handled',
        decision: details.decision,
        decisionReason: details.reason,
        postStatus: post.status,
        authorStatus: author.status
      },
      createdAt: handledAt
    });
    handledCount++;
  }

  // Persist the post and user status changes made above.
  await Post.bulkSave(posts);
  await User.bulkSave(users);
  await AuditLog.insertMany(auditDocs);

  console.log('Seed complete:');
  console.log('  cities:', cities.length);
  console.log('  zones:', zones.length);
  console.log('  users:', users.length);
  console.log('  posts:', posts.length);
  console.log('  reports:', reports.length, `(handled: ${handledCount}, open: ${reports.length - handledCount})`);
  console.log('  audit entries:', auditDocs.length);
  console.log('  demo admin:', admin.email);
  console.log('  demo moderator:', moderator.email);

  await disconnectDb();
}

// Direct MongoDB call used only to reset the append-only audit collection for seeding.
async function mongooseCollectionDeleteMany(name) {
  const { default: mongoose } = await import('mongoose');
  await mongoose.connection.db.collection(name).deleteMany({});
}

seed().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await disconnectDb();
  process.exitCode = 1;
});
