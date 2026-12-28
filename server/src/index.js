import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

await connectDb(env.mongoUri);
const app = createApp();
app.listen(env.port, () => {
  console.log(`ByMap moderation API listening on http://127.0.0.1:${env.port}`);
});
