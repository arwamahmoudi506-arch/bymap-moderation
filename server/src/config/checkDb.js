import { env } from './env.js';
import { connectDb, disconnectDb } from './db.js';

// Quick setup check: confirms .env is loaded and MongoDB is reachable.
const connection = await connectDb(env.mongoUri);
console.log('MongoDB connected:', connection.name, 'at', connection.host);
await disconnectDb();
