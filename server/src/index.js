import { env } from './config/env.js';
import { connectDb } from './config/db.js';

await connectDb(env.mongoUri);
console.log('ByMap moderation API starting on port', env.port);
