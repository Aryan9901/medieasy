/**
 * Local ABHA Service — Industry-standard flow
 * ─────────────────────────────────────────────────────────────────────────
 * Key design decisions (matching real ABDM behaviour):
 *
 * 1. MOBILE IS THE ANCHOR — Every ABHA is tied to a mobile number.
 *    If a user registers with a mobile that already has an ABHA, we
 *    return that existing ABHA instead of creating a duplicate.
 *
 * 2. ABHA ADDRESS = name + phone_suffix + @medieasy (guaranteed unique)
 *    Format: rajesh9876@medieasy  (name + last 4 digits of mobile)
 *
 * 3. ABHA NUMBER = 14-digit unique random (XXXX-XXXX-XXXX-XX)
 *
 * 4. OTP is sent to mobile. Same mobile = same ABHA profile.
 *
 * 5. Auto-consent on creation (dev mode auto-approves in 3s).
 *
 * When ABDM_MODE=live → swap local functions for real ABDM V3 API calls.
 */

const crypto = require("crypto");
const db     = require("../config/database");
const { publish } = require("./abhaEventQueue");

// ─── OTP store (in-memory, TTL 10 min) ───────────────────────────────────
const otpStore = new Map();

function storeOtp(txnId, data) {
  otpStore.set(txnId, { ...data, expiresAt: Date.now() + 10 * 60 * 1000 });
}

function getOtp(txnId) {
  const entry = otpStore.get(txnId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) { otpStore.delete(txnId); return null; }
  return entry;
}

function newId() { return crypto.randomBytes(16).toString("hex"); }

// ─── Generate unique 14-digit ABHA number ─────────────────────────────────
async function generateAbhaNumber() {
  let abhaNumber, exists = true;
  while (exists) {
    const d = Array.from({ length: 14 }, () => Math.floor(Math.random() * 10)).join("");
    abhaNumber = `${d.slice(0,4)}-${d.slice(4,8)}-${d.slice(8,12)}-${d.slice(12)}`;
    exists = await db.get("SELECT id FROM abha_profiles WHERE abha_number=?", [abhaNumber]);
  }
  return abhaNumber;
}

// ─── Generate ABHA address tied to name + mobile (unique & predictable) ───
// Format: rajesh9876@medieasy  → human-readable + mobile-anchored
async function generateAbhaAddress(name, mobile) {
  const namePart   = (name || "user").toLowerCase().replace(/[^a-z]/g, "").slice(0, 10);
  const mobilePart = mobile ? String(mobile).replace(/\D/g, "").slice(-4) : "";
  const base       = `${namePart}${mobilePart}`;

  let address = `${base}@medieasy`;
  let exists  = await db.get("SELECT id FROM abha_profiles WHERE abha_address=?", [address]);
  let suffix  = 1;
  while (exists) {
    address = `${base}${suffix}@medieasy`;
    exists  = await db.get("SELECT id FROM abha_profiles WHERE abha_address=?", [address]);
    suffix++;
  }
  return address;
}

// ─── STEP 1: Send OTP to mobile ───────────────────────────────────────────
async function sendOtp(userId, mobile, purpose = "register") {
  if (!mobile || String(mobile).replace(/\D/g, "").length < 10) {
    throw new Error("Valid 10-digit mobile number is required");
  }

  const cleanMobile = String(mobile).replace(/\D/g, "").slice(-10);
  const otp   = Math.floor(100000 + Math.random() * 900000).toString();
  const txnId = newId();

  storeOtp(txnId, { otp, userId, mobile: cleanMobile, purpose });

  console.log(`\n[ABHA OTP] ──────────────────────────────`);
  console.log(`  Purpose : ${purpose}`);
  console.log(`  Mobile  : ${cleanMobile}`);
  console.log(`  OTP     : ${otp}   (valid 10 min)`);
  console.log(`  TxnId   : ${txnId}`);
  console.log(`──────────────────────────────────────────\n`);

  await publish("abha.otp.send", { userId, mobile: cleanMobile, purpose, txnId });

  return { txnId, message: "OTP sent to registered mobile number" };
}

// ─── STEP 2: Verify OTP → create or fetch existing ABHA ──────────────────
// KEY BUG FIX: If this mobile already has an ABHA (from any user), return it.
// A mobile number maps to exactly ONE ABHA — same as real ABDM behaviour.
async function verifyOtpAndRegister(userId, txnId, otp, profileData = {}) {
  const entry = getOtp(txnId);
  if (!entry)                    throw new Error("OTP expired or invalid transaction ID");
  if (entry.userId !== userId)   throw new Error("OTP transaction does not belong to this user");
  if (entry.otp !== String(otp)) throw new Error("Incorrect OTP");

  otpStore.delete(txnId);

  const mobile = entry.mobile;

  // 1. Check if THIS user already has an ABHA
  const existingForUser = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=?", [userId]
  );
  if (existingForUser) {
    return { message: "ABHA already linked to your account", profile: sanitize(existingForUser), isNew: false };
  }

  // 2. Check if THIS MOBILE already has an ABHA (from another account or standalone)
  const existingForMobile = await db.get(
    "SELECT * FROM abha_profiles WHERE mobile=?", [mobile]
  );
  if (existingForMobile) {
    // Link it to this user instead of creating a new one
    await db.run(
      "UPDATE abha_profiles SET user_id=?, updated_at=datetime('now') WHERE id=?",
      [userId, existingForMobile.id]
    );
    const updated = await db.get("SELECT * FROM abha_profiles WHERE id=?", [existingForMobile.id]);
    await _autoConsent(userId, updated.abha_address);
    return { message: "Existing ABHA found for this mobile and linked to your account", profile: sanitize(updated), isNew: false };
  }

  // 3. Create brand new ABHA
  const user = await db.get("SELECT name, phone, gender, age FROM users WHERE id=?", [userId]);

  const name        = profileData.name   || user?.name   || "User";
  const gender      = profileData.gender || user?.gender || null;
  const dob         = profileData.dob    || null;
  const state       = profileData.state  || null;
  const district    = profileData.district || null;

  const abhaNumber  = await generateAbhaNumber();
  const abhaAddress = await generateAbhaAddress(name, mobile);  // mobile-anchored address
  const id          = newId();

  await db.run(
    `INSERT INTO abha_profiles
       (id, user_id, abha_number, abha_address, name, gender, date_of_birth,
        mobile, state_name, district_name, raw_profile, verification_mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local')`,
    [id, userId, abhaNumber, abhaAddress, name, gender, dob,
     mobile, state, district,
     JSON.stringify({ abhaNumber, abhaAddress, name, gender, dob, mobile, source: "local" })]
  );

  const profile = await db.get("SELECT * FROM abha_profiles WHERE id=?", [id]);

  await publish("abha.register", { userId, abhaNumber, abhaAddress });
  await _autoConsent(userId, abhaAddress);

  return { message: "ABHA created successfully", profile: sanitize(profile), isNew: true };
}

// ─── Link existing ABHA by number or address ─────────────────────────────
async function linkAbha(userId, { abhaNumber, abhaAddress, name, mobile }) {
  if (!abhaNumber && !abhaAddress) {
    throw new Error("Provide ABHA number or ABHA address");
  }

  // Check if already linked to this user
  const existingForUser = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=?", [userId]
  );

  // Check if claimed by another user (build dynamically only for supplied fields)
  const claimClauses = [];
  const claimParams = [];
  if (abhaNumber && String(abhaNumber).trim()) {
    claimClauses.push("abha_number=?");
    claimParams.push(String(abhaNumber).trim());
  }
  if (abhaAddress && String(abhaAddress).trim()) {
    claimClauses.push("abha_address=?");
    claimParams.push(String(abhaAddress).trim());
  }
  if (claimClauses.length > 0) {
    const claimed = await db.get(
      `SELECT user_id FROM abha_profiles WHERE (${claimClauses.join(" OR ")}) AND user_id != ?`,
      [...claimParams, userId]
    );
    if (claimed) throw new Error("This ABHA is already linked to another account");
  }

  const user = await db.get("SELECT name, phone FROM users WHERE id=?", [userId]);
  const cleanMobile = mobile ? String(mobile).replace(/\D/g, "").slice(-10) : user?.phone || null;

  if (existingForUser) {
    await db.run(
      `UPDATE abha_profiles
       SET abha_number=COALESCE(?,abha_number),
           abha_address=COALESCE(?,abha_address),
           name=COALESCE(?,name),
           mobile=COALESCE(?,mobile),
           verification_mode='linked',
           updated_at=datetime('now')
       WHERE user_id=?`,
      [abhaNumber || null, abhaAddress || null, name || null, cleanMobile, userId]
    );
  } else {
    const id           = newId();
    const finalAddress = abhaAddress || await generateAbhaAddress(name || user?.name || "user", cleanMobile);
    await db.run(
      `INSERT INTO abha_profiles
         (id, user_id, abha_number, abha_address, name, mobile, raw_profile, verification_mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'linked')`,
      [id, userId, abhaNumber || null, finalAddress,
       name || user?.name || null, cleanMobile,
       JSON.stringify({ abhaNumber, abhaAddress, name, mobile: cleanMobile, source: "linked" })]
    );
  }

  const profile = await db.get("SELECT * FROM abha_profiles WHERE user_id=?", [userId]);
  await publish("abha.link", { userId, abhaNumber, abhaAddress });
  await _autoConsent(userId, profile?.abha_address);

  return { message: "ABHA linked successfully", profile: sanitize(profile) };
}

// ─── Get profile (normalized camelCase matching sanitize()) ───────────────
async function getProfile(userId) {
  const profile = await db.get(
    "SELECT * FROM abha_profiles WHERE user_id=? ORDER BY linked_at DESC LIMIT 1",
    [userId]
  );
  if (!profile) return null;
  return {
    ...sanitize(profile),
    // Also preserve snake_case aliases for backward compatibility
    abha_number: profile.abha_number,
    abha_address: profile.abha_address,
    date_of_birth: profile.date_of_birth,
    state_name: profile.state_name,
    district_name: profile.district_name,
    verification_mode: profile.verification_mode || "local",
    linked_at: profile.linked_at,
    raw_profile: safeJSON(profile.raw_profile, {}),
  };
}

// ─── Raise consent ────────────────────────────────────────────────────────
async function requestConsent(userId, { dateFrom, dateTo, purpose = "CAREMGT", hipId } = {}) {
  const profile = await db.get("SELECT * FROM abha_profiles WHERE user_id=?", [userId]);
  if (!profile) throw new Error("No ABHA profile found. Create or link ABHA first.");

  const from = dateFrom || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to   = dateTo   || new Date().toISOString().slice(0, 10);

  const consentId = newId();
  await db.run(
    `INSERT INTO abha_consents
       (id, user_id, consent_request_id, status, hip_id, date_range_from, date_range_to, purpose)
     VALUES (?, ?, ?, 'REQUESTED', ?, ?, ?, ?)`,
    [consentId, userId, newId(), hipId || null, from, to, purpose]
  );

  await publish("abha.consent.request", { userId, consentId, abhaAddress: profile.abha_address });

  const mode = process.env.ABDM_MODE === "live" ? "live" : "local";
  return {
    consentId, status: "REQUESTED",
    message: mode === "local"
      ? "Consent request created. Auto-approving in 3 seconds (local dev mode)."
      : "Consent request sent. Patient must approve in ABHA app.",
    mode,
  };
}

// ─── Get consents ─────────────────────────────────────────────────────────
async function getConsents(userId) {
  return db.all("SELECT * FROM abha_consents WHERE user_id=? ORDER BY created_at DESC", [userId]);
}

// ─── Get ABHA health records ──────────────────────────────────────────────
async function getAbhaRecords(userId) {
  const rows = await db.all(
    "SELECT * FROM abha_health_records WHERE user_id=? ORDER BY received_at DESC",
    [userId]
  );
  return rows.map((r) => ({
    ...r,
    fhir_bundle:    safeJSON(r.fhir_bundle, {}),
    extracted_info: safeJSON(r.extracted_info, {}),
  }));
}

// ─── Trigger records fetch ────────────────────────────────────────────────
async function fetchRecordsForConsent(userId, consentId) {
  const consent = await db.get(
    "SELECT * FROM abha_consents WHERE id=? AND user_id=?", [consentId, userId]
  );
  if (!consent) throw new Error("Consent not found");
  if (consent.status !== "GRANTED") {
    throw new Error(`Consent is '${consent.status}'. Must be GRANTED to fetch records.`);
  }
  await publish("abha.records.sync", { userId, consentId, source: "manual" });
  return { message: "Records sync triggered" };
}

// ─── Event history ────────────────────────────────────────────────────────
async function getEventHistory(userId, limit = 20) {
  const events = await db.all(
    "SELECT * FROM abha_events ORDER BY created_at DESC LIMIT ?", [limit]
  );
  return events
    .filter((e) => { try { return JSON.parse(e.payload).userId === userId; } catch { return false; } })
    .map((e) => ({ ...e, payload: safeJSON(e.payload, {}), result: safeJSON(e.result, null) }));
}

// ─── Internal: auto-consent after ABHA creation ───────────────────────────
async function _autoConsent(userId, abhaAddress) {
  try {
    const existing = await db.get(
      "SELECT id FROM abha_consents WHERE user_id=? AND status IN ('REQUESTED','GRANTED') LIMIT 1",
      [userId]
    );
    if (existing) return;

    const from      = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to        = new Date().toISOString().slice(0, 10);
    const consentId = newId();
    await db.run(
      `INSERT INTO abha_consents
         (id, user_id, consent_request_id, status, date_range_from, date_range_to, purpose)
       VALUES (?, ?, ?, 'REQUESTED', ?, ?, 'CAREMGT')`,
      [consentId, userId, newId(), from, to]
    );
    await publish("abha.consent.request", { userId, consentId, abhaAddress });
  } catch (e) {
    console.warn("Auto-consent failed:", e.message);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────
function sanitize(p) {
  return {
    id:           p.id,
    abhaNumber:   p.abha_number,
    abhaAddress:  p.abha_address,
    name:         p.name,
    gender:       p.gender,
    dob:          p.date_of_birth,
    mobile:       p.mobile ? "****" + String(p.mobile).slice(-4) : null,
    state:        p.state_name,
    district:     p.district_name,
    mode:         p.verification_mode || "local",
    linkedAt:     p.linked_at,
  };
}

function safeJSON(val, fallback) {
  if (!val) return fallback;
  if (typeof val === "object") return val;
  try { return JSON.parse(val); } catch { return fallback; }
}

module.exports = {
  sendOtp, verifyOtpAndRegister, linkAbha,
  getProfile, requestConsent, getConsents,
  getAbhaRecords, fetchRecordsForConsent, getEventHistory,
};
