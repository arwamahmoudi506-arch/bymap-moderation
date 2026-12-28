import mongoose from 'mongoose';
import { env } from './env.js';
import { connectDb, disconnectDb } from './db.js';
import { City, Zone, User, Post, Report, AuditLog } from '../models/index.js';

await connectDb(env.mongoUri);

console.log('Registered models:', mongoose.modelNames().join(', '));

// Validate sample documents in memory (nothing is written to MongoDB).
const cityId = new mongoose.Types.ObjectId();
const validReport = new Report({
  post: new mongoose.Types.ObjectId(),
  reporter: new mongoose.Types.ObjectId(),
  city: cityId,
  reason: 'spam',
  description: 'Sample validation'
});
await validReport.validate();
console.log('Valid report: OK');

const invalidReport = new Report({ reason: 'not-a-reason' });
let rejected = false;
try {
  await invalidReport.validate();
} catch {
  rejected = true;
}
console.log('Invalid reason rejected:', rejected);

const log = new AuditLog({
  actor: new mongoose.Types.ObjectId(),
  actorEmail: 'admin@bymap.tn',
  action: 'LOGIN',
  targetType: 'session',
  before: { authenticated: false },
  after: { authenticated: true }
});
await log.validate();
console.log('Valid audit log: OK');

for (const model of [City, Zone, User, Post, Report, AuditLog]) {
  console.log(model.modelName, 'indexes:', model.schema.indexes().length);
}

await disconnectDb();
