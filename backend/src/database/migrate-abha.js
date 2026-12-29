/**
 * ABHA tables migration
 * Run: node src/database/migrate-abha.js
 * Safe to run multiple times (all statements use IF NOT EXISTS / IF NOT COLUMN).
 */

const db = require("../config/database");

async function migrate() {
  console.log("Running ABHA migration...");

  // ── abha_profiles ────────────────────────────────────────────────────────
  await db.run(`
    CREATE TABLE IF NOT EXISTS abha_profiles (
      id                TEXT PRIMARY KEY,
      user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      abha_number       TEXT UNIQUE,
      abha_address      TEXT UNIQUE,
      name              TEXT,
      gender            TEXT,
      date_of_birth     TEXT,
      mobile            TEXT,
      state_name        TEXT,
      district_name     TEXT,
      raw_profile       TEXT DEFAULT '{}',
      verification_mode TEXT DEFAULT 'local',
      linked_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Add verification_mode column if upgrading from older schema
  try {
    await db.run(`ALTER TABLE abha_profiles ADD COLUMN verification_mode TEXT DEFAULT 'local'`);
  } catch { /* column already exists */ }

  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_profiles_user ON abha_profiles(user_id)`);
  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_profiles_number ON abha_profiles(abha_number)`);
  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_profiles_address ON abha_profiles(abha_address)`);

  // ── abha_consents ────────────────────────────────────────────────────────
  await db.run(`
    CREATE TABLE IF NOT EXISTS abha_consents (
      id                  TEXT PRIMARY KEY,
      user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      consent_request_id  TEXT,
      consent_artefact_id TEXT,
      status              TEXT DEFAULT 'REQUESTED',
      hip_id              TEXT,
      date_range_from     TEXT,
      date_range_to       TEXT,
      purpose             TEXT DEFAULT 'CAREMGT',
      created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_consents_user ON abha_consents(user_id)`);
  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_consents_status ON abha_consents(status)`);

  // ── abha_health_records ───────────────────────────────────────────────────
  await db.run(`
    CREATE TABLE IF NOT EXISTS abha_health_records (
      id               TEXT PRIMARY KEY,
      user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      consent_id       TEXT REFERENCES abha_consents(id),
      fhir_bundle      TEXT DEFAULT '{}',
      record_type      TEXT,
      care_context_ref TEXT,
      hip_id           TEXT,
      status           TEXT DEFAULT 'received',
      extracted_info   TEXT DEFAULT '{}',
      received_at      DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Add status column if upgrading
  try {
    await db.run(`ALTER TABLE abha_health_records ADD COLUMN status TEXT DEFAULT 'received'`);
  } catch { /* column already exists */ }

  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_records_user ON abha_health_records(user_id)`);
  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_records_consent ON abha_health_records(consent_id)`);

  // ── abha_events (the queue log) ───────────────────────────────────────────
  await db.run(`
    CREATE TABLE IF NOT EXISTS abha_events (
      id         TEXT PRIMARY KEY,
      topic      TEXT NOT NULL,
      payload    TEXT DEFAULT '{}',
      status     TEXT DEFAULT 'queued',
      result     TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_events_topic  ON abha_events(topic)`);
  await db.run(`CREATE INDEX IF NOT EXISTS idx_abha_events_status ON abha_events(status)`);

  console.log("ABHA migration complete.");
  if (require.main === module) process.exit(0);
}

if (require.main === module) {
  migrate().catch((e) => {
  console.error("Migration failed:", e);
  process.exit(1);
  });
}

module.exports = migrate;
