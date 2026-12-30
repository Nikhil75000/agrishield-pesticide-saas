import dotenv from 'dotenv';
dotenv.config();

import { connectDB, db } from '../config/db.js';

await connectDB();
await db.resetToSeed();
console.log('[Seed] Database reset to initial AgriShield sample data.');
process.exit(0);
