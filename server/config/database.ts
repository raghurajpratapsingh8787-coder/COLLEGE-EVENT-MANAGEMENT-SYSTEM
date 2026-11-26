import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env';

let memoryServer: MongoMemoryServer | null = null;
let isConnected = false;

export async function connectDatabase(): Promise<void> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return;
  }

  let uri = env.mongodbUri;

  if (!uri) {
    try {
      memoryServer = await MongoMemoryServer.create({
        instance: {
          dbPath: env.paths.mongoDbDir,
          storageEngine: 'wiredTiger',
        },
      });
      uri = memoryServer.getUri();
    } catch {
      // Fallback to ephemeral in-memory instance if lock file contention occurs
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
    }
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    dbName: 'quadra_events',
    serverSelectionTimeoutMS: 10000,
  });

  isConnected = true;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  isConnected = false;
}
