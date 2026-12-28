import { env } from './env.js';
import { connectDb, disconnectDb } from './db.js';
import { City, Zone, User, Post, Report, AuditLog } from '../models/index.js';

await connectDb(env.mongoUri);

const counts = await Promise.all([
  City.countDocuments(),
  Zone.countDocuments(),
  User.countDocuments(),
  Post.countDocuments(),
  Report.countDocuments(),
  AuditLog.countDocuments()
]);
console.log('Counts (cities, zones, users, posts, reports, audit):', counts.join(', '));

const span = await Report.aggregate([
  { $group: { _id: null, min: { $min: '$createdAt' }, max: { $max: '$createdAt' } } }
]);
console.log('Report date span (days):', ((span[0].max - span[0].min) / 86400000).toFixed(1));
console.log('Reasons:', (await Report.distinct('reason')).join(', '));
console.log('Decisions:', (await Report.distinct('decision')).join(', '));
console.log('Audit actions:', (await AuditLog.distinct('action')).join(', '));

const dups = await Report.aggregate([
  { $match: { status: 'open' } },
  { $group: { _id: '$post', n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } },
  { $count: 'postsWithSeveralOpenReports' }
]);
console.log('Posts with >1 open report:', dups[0]?.postsWithSeveralOpenReports || 0);
console.log('Decision audit entries:', await AuditLog.countDocuments({ action: { $ne: 'LOGIN' } }));
console.log('Future-dated handled reports:', await Report.countDocuments({ handledAt: { $gt: new Date() } }));

await disconnectDb();
