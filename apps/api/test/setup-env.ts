import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Runs before the test files are imported: ConfigModule validates the
// environment as soon as AppModule is loaded, so the values must exist first.
process.env.DATABASE_URL ??= 'postgres://test:test@localhost:5432/test';
process.env.WEB_ORIGIN ??= 'http://localhost:3000';
process.env.MEDIA_DIR = join(tmpdir(), 'cornergood-test-media');
process.env.OTP_SECRET ??= 'test-only-otp-secret-0123456789abcdef';
// Tests never reach a real provider, whatever the root .env says (ADR-082).
process.env.SMS_PROVIDER = 'console';
process.env.MAIL_PROVIDER = 'console';
process.env.KONDJIGBALE_API_KEY = '';
process.env.KONDJIGBALE_ACCESS_TOKEN = '';
process.env.KONDJIGBALE_CHANNEL = '';
process.env.KONDJIGBALE_USER_KEY = '';
process.env.KONDJIGBALE_CLIENT_PHONE = '';
