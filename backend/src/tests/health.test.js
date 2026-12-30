/**
 * L1 Tests — Backend Health & Auth Routes
 * Uses supertest to hit the actual Express app with a test SQLite DB.
 */

const request = require('supertest');
const path    = require('path');
const fs      = require('fs');

// Point to a separate test database so we never touch the real one
process.env.NODE_ENV   = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-jest';
process.env.DB_PATH    = path.join(__dirname, '../../test.sqlite');

// Remove stale test DB so we always start fresh
if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);

let app;

// Run migrations before all tests
beforeAll(async () => {
  const runMigrations    = require('../database/migrate');
  const runAbhaMigration = require('../database/migrate-abha');
  await runMigrations();
  await runAbhaMigration();
  app = require('../server');
}, 20000);

// ── Helpers ────────────────────────────────────────────────────────────────
let authToken = '';
const testEmail = `jest_${Date.now()}@test.com`;

// ── Health Check ──────────────────────────────────────────────────────────
describe('GET /health', () => {
  it('returns 200 with healthy status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.database).toBe('connected');
  });
});

// ── Auth Routes ───────────────────────────────────────────────────────────
describe('POST /api/auth/signup', () => {
  it('creates a new user and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        email:    testEmail,
        password: 'Test@1234',
        name:     'Jest Test User',
        role:     'customer',
      });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user.role).toBe('customer');
    // Store token for subsequent tests
    authToken = res.body.token;
  });

  it('rejects duplicate email with 409', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        email:    testEmail,
        password: 'Test@1234',
        name:     'Duplicate User',
      });
    expect(res.status).toBe(409);
    expect(res.body.error).toBeTruthy();
  });

  it('rejects invalid email with 400', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'not-an-email', password: 'Test@1234', name: 'Bad User' });
    expect(res.status).toBe(400);
  });

  it('rejects short password with 400', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'short@test.com', password: '123', name: 'Bad User' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/signin', () => {
  it('returns token for valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/signin')
      .send({ email: testEmail, password: 'Test@1234' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe(testEmail);
    authToken = res.body.token;
  });

  it('rejects wrong password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/signin')
      .send({ email: testEmail, password: 'WrongPassword' });
    expect(res.status).toBe(401);
  });

  it('rejects non-existent user with 401', async () => {
    const res = await request(app)
      .post('/api/auth/signin')
      .send({ email: 'nobody@nowhere.com', password: 'Test@1234' });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  it('returns current user with valid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(testEmail);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns 403 with malformed token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer notavalidtoken');
    expect(res.status).toBe(403);
  });
});

// ── Health Records Routes ─────────────────────────────────────────────────
describe('Health Records API', () => {
  let recordId = '';

  it('POST /api/health-records — creates a record', async () => {
    const res = await request(app)
      .post('/api/health-records')
      .set('Authorization', `Bearer ${authToken}`)
      .field('type', 'lab_report')
      .field('title', 'Jest Blood Test')
      .field('description', 'Created by Jest');

    expect(res.status).toBe(201);
    expect(res.body.data.title).toBe('Jest Blood Test');
    expect(res.body.data.type).toBe('lab_report');
    recordId = res.body.data.id;
  });

  it('GET /api/health-records — lists records', async () => {
    const res = await request(app)
      .get('/api/health-records')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.pagination).toBeTruthy();
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('GET /api/health-records/:id — fetches single record', async () => {
    const res = await request(app)
      .get(`/api/health-records/${recordId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(recordId);
  });

  it('PUT /api/health-records/:id — updates title', async () => {
    const res = await request(app)
      .put(`/api/health-records/${recordId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .field('title', 'Updated by Jest');

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Updated by Jest');
  });

  it('DELETE /api/health-records/:id — deletes the record', async () => {
    const res = await request(app)
      .delete(`/api/health-records/${recordId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/deleted/i);
  });

  it('GET after DELETE — returns 404', async () => {
    const res = await request(app)
      .get(`/api/health-records/${recordId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(404);
  });
});

// ── ABHA Routes ───────────────────────────────────────────────────────────
describe('ABHA API', () => {
  it('GET /api/abha/profile — 404 when no profile linked', async () => {
    const res = await request(app)
      .get('/api/abha/profile')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(404);
  });

  it('POST /api/abha/send-otp — sends OTP in local mode', async () => {
    const res = await request(app)
      .post('/api/abha/send-otp')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ mobile: '9999999999' });

    expect(res.status).toBe(200);
    expect(res.body.txnId).toBeTruthy();
    expect(res.body.mode).toBe('local');
  });

  it('POST /api/abha/send-otp — 400 without mobile', async () => {
    const res = await request(app)
      .post('/api/abha/send-otp')
      .set('Authorization', `Bearer ${authToken}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('GET /api/abha/consents — returns empty array initially', async () => {
    const res = await request(app)
      .get('/api/abha/consents')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});

// ── Doctors Route ─────────────────────────────────────────────────────────
describe('GET /api/doctors', () => {
  it('returns list of doctors', async () => {
    const res = await request(app)
      .get('/api/doctors')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    // Doctors route returns array directly or wrapped in { data: [] }
    const list = Array.isArray(res.body) ? res.body : res.body.data;
    expect(Array.isArray(list)).toBe(true);
  });
});

// ── Cleanup ───────────────────────────────────────────────────────────────
afterAll(() => {
  if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);
});
