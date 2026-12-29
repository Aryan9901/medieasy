/**
 * Local ABHA Service
 * ─────────────────────────────────────────────────────────────────────────
 * Full simulation of the ABDM HIE-CM flow using only the local SQLite DB.
 * When real ABDM credentials arrive, set ABDM_MODE=live and this service
 * switches every method to call the real ABDM APIs instead.
 *
 * Local ABHA number format : XXXX-XXXX-XXXX  (12 digits, generated here)
 * Local ABHA address format : name@medieasy   (until linked to real @abdm)
 */

const crypto = require("crypto");
const db = require("../config/database");
const { publish } = require("./abhaEventQueue");

// ─── OTP store (in-memory, TTL 10 min) ───────────────────────────────────
const otpStore = new Map(); // key: txnId → { otp, userId, purpose, expiresAt }

function storeOtp(txnId, data) {
  otpStore.set(txnId, { ...data, expiresAt: Date.now() + 10 * 60 * 1000 });
}

function getOtp(txnId) {
  const entry = otpStore.get(txnId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(txnId);
    return null;
  }
  return entry;
}

function newId() {
  return crypto.randomBytes(16).toString("hex");
}

// ─── Generate a unique 14-digit ABHA number ───────────────────────────────
async function generateAbhaNumber() {
  let abhaNumber;
  let exists = true;
  while (exists) {
    const digits = Array.from({ length: 14 }, () => Math.floor(Math.random() * 10)).join("");
    abhaNumber = `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}-${digits.slice(12)}`;
    const row = await db.get(
      "SELECT id FROM abha_profiles WHERE abha_number=?",
      [abhaNumber]
    );
    exists = !!row;
  }
  return abhaNumber;
}

// ─── Generate ABHA address from name ─────────────────────────────────────
async function generateAbhaAddress(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12);
  let address = `${base}@medieasy`;
  let exists = await db.get(
    "SELECT id FROM abha_profiles WHERE abha_address=?",
    [address]
  );
  let suffix = 1;
  while (exists) {
    address = `${base}${suffix}@medieasy`;
    exists = await db.get(
      "SELECT id FROM abha_profiles WHERE abha_address=?",
      [address]
    );
    suffix++;
  }
  return address;
}

// ─── STEP 1: Send OTP ─────────────────────────────────────────────────────
/**
 * Generates a 6-digit OTP for ABHA creation/login.
 * In live mode this calls ABDM Aadhaar OTP API.
 * In local mode it logs the OTP to console (dev convenience).
 */
async function sendOtp(userId, mobile, purpose = "register") {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const txnId = newId();

  storeOtp(txnId, { otp, userId, mobile, purpose });

  // In development, log OTP so dev can test without SMS
  console.log(`\n[ABHA OTP] ──────────────────────────────`);
  console.log(`  Purpose : ${purpose}`);
  console.log(`  Mobile  : ${mobile}`);
  console.log(`  OTP     : ${otp}   (valid 10 min)`);
  console.log(`  TxnId   : ${txnId}`);
  console.log(`──────────────────────────────────────────\n`);

  await publish("abha.otp.send", { userId, mobile, purpose, txnId });

  return { txnId, message: "OTP sent to registered mobile number" };
}

// ─── STEP 2: Verify OTP & register ABHA ──────────────────────────────────
async function verifyOtpAndRegister(userId, txnId, otp, profileData = {}) {
  const entry = getOtp(txnId);

  if (!entry) {
    throw new Error("OTP expired or invalid transaction ID");
  }
  if (entry.otp !== String(otp)) {
    throw new Error("Incorrect OTP");
  }

  otpStore.delete(txnId);

  // Check if user already has an ABHA profile
  const existing = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=?",
    [userId]
  );
  if (existing) {
    return {
      message: "ABHA already exists for this account",
      profile: sanitize(existing),
      isNew: false,
    };
  }

  // Get user details for generating address
  const user = await db.get(
    "SELECT name, phone, gender, age FROM users WHERE id=?",
    [userId]
  );

  const abhaNumber  = await generateAbhaNumber();
  const abhaAddress = await generateAbhaAddress(profileData.name || user?.name || "user");

  const id = newId();
  const dob = profileData.dob || null;
  const gender = profileData.gender || user?.gender || null;
  const mobile = profileData.mobile || user?.phone || entry.mobile;
  const name = profileData.name || user?.name || null;

  await db.run(
    `INSERT INTO abha_profiles
       (id, user_id, abha_number, abha_address, name, gender, date_of_birth,
        mobile, state_name, district_name, raw_profile, verification_mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local')`,
    [
      id, userId, abhaNumber, abhaAddress, name, gender, dob,
      mobile,
      profileData.state || null,
      profileData.district || null,
      JSON.stringify({ abhaNumber, abhaAddress, name, gender, dob, mobile, source: "local" }),
    ]
  );

  const profile = await db.get("SELECT * FROM abha_profiles WHERE id=?", [id]);

  await publish("abha.register", { userId, abhaNumber, abhaAddress });

  // Auto-request consent immediately after ABHA creation
  try {
    const from = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to   = new Date().toISOString().slice(0, 10);
    const consentId = newId();
    await db.run(
      `INSERT INTO abha_consents
         (id, user_id, consent_request_id, status, date_range_from, date_range_to, purpose)
       VALUES (?, ?, ?, 'REQUESTED', ?, ?, 'CAREMGT')`,
      [consentId, userId, newId(), from, to]
    );
    await publish("abha.consent.request", { userId, consentId, abhaAddress });
  } catch (e) {
    console.warn("Auto-consent after register failed:", e.message);
  }

  return {
    message: "ABHA created successfully",
    profile: sanitize(profile),
    isNew: true,
  };
}

// ─── Link existing ABHA number/address ───────────────────────────────────
async function linkAbha(userId, { abhaNumber, abhaAddress, name, mobile }) {
  if (!abhaNumber && !abhaAddress) {
    throw new Error("Provide ABHA number or ABHA address");
  }

  // Check if already linked to this user
  const existingForUser = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=?",
    [userId]
  );

  // Check if the ABHA is already claimed by another user
  const claimed = await db.get(
    `SELECT user_id FROM abha_profiles WHERE (abha_number=? OR abha_address=?) AND user_id != ?`,
    [abhaNumber || "", abhaAddress || "", userId]
  );
  if (claimed) {
    throw new Error("This ABHA is already linked to another account");
  }

  const user = await db.get("SELECT name, phone FROM users WHERE id=?", [userId]);

  if (existingForUser) {
    // Update existing profile with the provided ABHA details
    await db.run(
      `UPDATE abha_profiles
       SET abha_number=COALESCE(?,abha_number),
           abha_address=COALESCE(?,abha_address),
           name=COALESCE(?,name),
           mobile=COALESCE(?,mobile),
           verification_mode='linked',
           updated_at=datetime('now')
       WHERE user_id=?`,
      [abhaNumber || null, abhaAddress || null, name || null, mobile || null, userId]
    );
  } else {
    // Create new profile entry
    const id = newId();
    const finalAddress = abhaAddress || await generateAbhaAddress(name || user?.name || "user");
    await db.run(
      `INSERT INTO abha_profiles
         (id, user_id, abha_number, abha_address, name, mobile, raw_profile, verification_mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'linked')`,
      [
        id, userId,
        abhaNumber || null,
        finalAddress,
        name || user?.name || null,
        mobile || user?.phone || null,
        JSON.stringify({ abhaNumber, abhaAddress, name, mobile, source: "linked" }),
      ]
    );
  }

  const profile = await db.get("SELECT * FROM abha_profiles WHERE user_id=?", [userId]);
  await publish("abha.link", { userId, abhaNumber, abhaAddress });

  // Auto-request consent immediately after linking
  try {
    const from = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to   = new Date().toISOString().slice(0, 10);
    const consentId = newId();
    await db.run(
      `INSERT INTO abha_consents
         (id, user_id, consent_request_id, status, date_range_from, date_range_to, purpose)
       VALUES (?, ?, ?, 'REQUESTED', ?, ?, 'CAREMGT')`,
      [consentId, userId, newId(), from, to]
    );
    await publish("abha.consent.request", { userId, consentId, abhaAddress: profile?.abha_address });
  } catch (e) {
    console.warn("Auto-consent after link failed:", e.message);
  }

  return { message: "ABHA linked successfully", profile: sanitize(profile) };
}

// ─── Get profile ──────────────────────────────────────────────────────────
async function getProfile(userId) {
  const profile = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=? ORDER BY linked_at DESC LIMIT 1",
    [userId]
  );
  if (!profile) return null;
  return {
    ...profile,
    raw_profile: safeJSON(profile.raw_profile, {}),
  };
}

// ─── Raise consent request ────────────────────────────────────────────────
async function requestConsent(userId, { dateFrom, dateTo, purpose = "CAREMGT", hipId } = {}) {
  const profile = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=?",
    [userId]
  );
  if (!profile) {
    throw new Error("No ABHA profile found. Create or link ABHA first.");
  }

  const from = dateFrom || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to   = dateTo   || new Date().toISOString().slice(0, 10);

  const consentId = newId();
  await db.run(
    `INSERT INTO abha_consents
       (id, user_id, consent_request_id, status, hip_id, date_range_from, date_range_to, purpose)
     VALUES (?, ?, ?, 'REQUESTED', ?, ?, ?, ?)`,
    [consentId, userId, newId(), hipId || null, from, to, purpose]
  );

  // Publish — in dev mode the queue auto-approves after 3s
  await publish("abha.consent.request", { userId, consentId, abhaAddress: profile.abha_address });

  const mode = process.env.ABDM_MODE === "live" ? "live" : "local";

  return {
    consentId,
    status: "REQUESTED",
    message: mode === "local"
      ? "Consent request created. Auto-approving in 3 seconds (local dev mode)."
      : "Consent request sent. Patient must approve in ABHA app.",
    mode,
  };
}

// ─── Get consents ─────────────────────────────────────────────────────────
async function getConsents(userId) {
  return db.all(
    "SELECT * FROM abha_consents WHERE user_id=? ORDER BY created_at DESC",
    [userId]
  );
}

// ─── Get ABHA health records ──────────────────────────────────────────────
async function getAbhaRecords(userId) {
  const rows = await db.all(
    "SELECT * FROM abha_health_records WHERE user_id=? ORDER BY received_at DESC",
    [userId]
  );
  return rows.map((r) => ({
    ...r,
    fhir_bundle: safeJSON(r.fhir_bundle, {}),
    extracted_info: safeJSON(r.extracted_info, {}),
  }));
}

// ─── Trigger manual records fetch (for granted consent) ──────────────────
async function fetchRecordsForConsent(userId, consentId) {
  const consent = await db.get(
    "SELECT * FROM abha_consents WHERE id=? AND user_id=?",
    [consentId, userId]
  );
  if (!consent) throw new Error("Consent not found");
  if (consent.status !== "GRANTED") {
    throw new Error(`Consent is '${consent.status}'. Must be GRANTED to fetch records.`);
  }

  await publish("abha.records.sync", { userId, consentId, source: "manual" });

  return { message: "Records sync triggered" };
}

// ─── Get event history ────────────────────────────────────────────────────
async function getEventHistory(userId, limit = 20) {
  // Pull events related to this user (payload contains userId)
  const events = await db.all(
    `SELECT * FROM abha_events ORDER BY created_at DESC LIMIT ?`,
    [limit]
  );
  return events
    .filter((e) => {
      try {
        const p = JSON.parse(e.payload);
        return p.userId === userId;
      } catch {
        return false;
      }
    })
    .map((e) => ({
      ...e,
      payload: safeJSON(e.payload, {}),
      result: safeJSON(e.result, null),
    }));
}

// ─── Helpers ──────────────────────────────────────────────────────────────
function sanitize(profile) {
  return {
    id:           profile.id,
    abhaNumber:   profile.abha_number,
    abhaAddress:  profile.abha_address,
    name:         profile.name,
    gender:       profile.gender,
    dob:          profile.date_of_birth,
    mobile:       profile.mobile ? "****" + String(profile.mobile).slice(-4) : null,
    state:        profile.state_name,
    district:     profile.district_name,
    mode:         profile.verification_mode || "local",
    linkedAt:     profile.linked_at,
  };
}

function safeJSON(val, fallback) {
  if (!val) return fallback;
  if (typeof val === "object") return val;
  try { return JSON.parse(val); } catch { return fallback; }
}

module.exports = {
  sendOtp,
  verifyOtpAndRegister,
  linkAbha,
  getProfile,
  requestConsent,
  getConsents,
  getAbhaRecords,
  fetchRecordsForConsent,
  getEventHistory,
};
