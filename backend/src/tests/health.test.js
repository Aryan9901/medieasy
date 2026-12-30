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

// ── Doctor CRUD (Manager) & Appointments Authz ────────────────────────────
describe('Doctor CRUD & Appointments API', () => {
  let managerToken = '';
  let doctorId = '';
  let appointmentId = '';
  let otherUserToken = '';

  beforeAll(async () => {
    const db = require('../config/database');
    const AuthUtils = require('../utils/auth');
    const crypto = require('crypto');

    const mgrId = crypto.randomBytes(16).toString('hex');
    const pwHash = await AuthUtils.hashPassword('Manager@1234');
    await db.run(
      `INSERT INTO users (id, email, password_hash, name, role, is_active)
       VALUES (?, ?, ?, ?, 'manager', 1)`,
      [mgrId, `mgr_${Date.now()}@test.com`, pwHash, 'Test Manager']
    );
    managerToken = AuthUtils.generateToken({ userId: mgrId, email: 'mgr@test.com', role: 'manager' });
    await AuthUtils.createSession(mgrId, managerToken);

    const otherRes = await request(app)
      .post('/api/auth/signup')
      .send({ email: `other_${Date.now()}@test.com`, password: 'Test@1234', name: 'Other User' });
    otherUserToken = otherRes.body.token;
  });

  it('POST /api/doctors — rejects non-manager with 403', async () => {
    const res = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: 'Dr. Blocked', specialization: 'General' });
    expect(res.status).toBe(403);
  });

  it('POST /api/doctors — manager creates a doctor in DB', async () => {
    const res = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Dr. Jest Test',
        specialization: 'Cardiology',
        experience: 10,
        consultation_fee: 700,
        languages: ['en', 'hi'],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeTruthy();
    expect(res.body.data.available).toBe(true);
    doctorId = res.body.data.id;
  });

  it('PATCH /api/doctors/:id — manager updates availability', async () => {
    const res = await request(app)
      .patch(`/api/doctors/${doctorId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ available: false, consultation_fee: 800 });
    expect(res.status).toBe(200);
    expect(res.body.data.available).toBe(false);
    expect(res.body.data.consultation_fee).toBe(800);
  });

  it('POST /api/appointments — books an appointment with valid doctor', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        doctor_id: doctorId,
        scheduled_at: '2027-01-10T10:00:00.000Z',
        symptoms: ['fever', 'cough'],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.meeting_link).toMatch(/^https:\/\/meet\.ffmuc\.net\/medieasy-[A-Z0-9]{10}$/);
    expect(res.body.data.symptoms).toEqual(['fever', 'cough']);
    appointmentId = res.body.data.id;
  });

  it('PATCH /api/appointments/:id — blocks unrelated user with 403', async () => {
    const res = await request(app)
      .patch(`/api/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ status: 'completed' });
    expect(res.status).toBe(403);
  });

  it('PATCH /api/appointments/:id — customer can cancel own appointment', async () => {
    const res = await request(app)
      .patch(`/api/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: 'cancelled' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
  });

  it('DELETE /api/doctors/:id — manager deletes doctor from DB', async () => {
    const res = await request(app)
      .delete(`/api/doctors/${doctorId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(res.status).toBe(200);
  });
});

// ── Diagnosis Route ───────────────────────────────────────────────────────
describe('POST /api/getDiagnosis', () => {
  it('returns 400 when symptoms are empty', async () => {
    const res = await request(app).post('/api/getDiagnosis').send({ age: 30, gender: 'male', symptoms: '' });
    expect(res.status).toBe(400);
  });

  it('returns structured diagnosis even without HF_API_KEY', async () => {
    const res = await request(app)
      .post('/api/getDiagnosis')
      .send({ age: 30, gender: 'male', symptoms: 'fever, cough' });
    expect(res.status).toBe(200);
    expect(res.body.diagnosis).toBeTruthy();
    expect(Array.isArray(res.body.diagnosis.possibleConditions)).toBe(true);
    expect(Array.isArray(res.body.diagnosis.recommendations)).toBe(true);
  });
});

// ── Change Password ───────────────────────────────────────────────────────
describe('POST /api/auth/change-password', () => {
  it('rejects wrong current password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ currentPassword: 'WrongPassword', newPassword: 'NewPassword123' });
    expect(res.status).toBe(401);
  });

  it('updates password with valid current password', async () => {
    const res = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ currentPassword: 'Test@1234', newPassword: 'NewPassword123' });
    expect(res.status).toBe(200);
  });
});

// ── Cleanup ───────────────────────────────────────────────────────────────
afterAll(() => {
  if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);
});
