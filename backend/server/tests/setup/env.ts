import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';

// Runs in the test process before any module is imported: point everything at the test branch.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error('TEST_DATABASE_URL is not set (see .env.example).');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = testUrl;
process.env.STORAGE_DRIVER = 'local';
process.env.STORAGE_LOCAL_DIR = path.join(os.tmpdir(), 'smsc-test-uploads');
delete process.env.CLOUDINARY_URL;

// Fixed, test-only secrets and token lifetimes (never used outside the test process).
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789-abcdefghijklmnop';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-9876543210-ponmlkjihgfedcba';
process.env.ACCESS_TOKEN_TTL = '30m';
process.env.REFRESH_TOKEN_TTL = '7d';
