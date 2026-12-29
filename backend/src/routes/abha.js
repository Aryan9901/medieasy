/**
 * ABHA Routes
 * ─────────────────────────────────────────────────────────────────────────
 * ABDM_MODE=local  → all calls handled by abhaLocalService (default, no credentials needed)
 * ABDM_MODE=live   → calls routed to real ABDM APIs (requires sandbox credentials)
 *
 * API surface is identical in both modes — only the implementation switches.
 *
 * Endpoints:
 *  POST /api/abha/send-otp              – send OTP to mobile for ABHA creation
 *  POST /api/abha/verify-otp            – verify OTP + create ABHA profile
 *  POST /api/abha/link                  – link existing ABHA number/address
 *  GET  /api/abha/profile               – get current user's ABHA profile
 *  POST /api/abha/consent               – raise consent request
 *  GET  /api/abha/consents              – list all consent requests
 *  POST /api/abha/health-info/request   – fetch data for a granted consent
 *  GET  /api/abha/records               – list synced ABHA health records
 *  GET  /api/abha/events                – event queue history (dev)
 *  POST /api/abha/consent/notify        – ABDM webhook (live mode)
 *  POST /api/abha/health-info/transfer  – ABDM webhook (live mode)
 */

const express = require("express");
const router  = express.Router();
const { authenticateToken } = require("../middleware/auth");
const local = require("../services/abhaLocalService");

const isLive = () => process.env.ABDM_MODE === "live";

// ─── POST /api/abha/send-otp ──────────────────────────────────────────────
// Body: { mobile, purpose? }
router.post("/send-otp", authenticateToken, async (req, res) => {
  try {
    const { mobile, purpose = "register" } = req.body;
    if (!mobile) return res.status(400).json({ error: "Mobile number is required" });

    if (isLive()) {
      // TODO: replace with real ABDM Aadhaar OTP call when credentials arrive
      return res.status(503).json({ error: "Live ABDM mode not yet configured" });
    }

    const result = await local.sendOtp(req.user.id, mobile, purpose);
    res.json({ message: result.message, txnId: result.txnId, mode: "local" });
  } catch (err) {
    console.error("send-otp error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/abha/verify-otp ───────────────────────────────────────────
// Body: { txnId, otp, name?, dob?, gender?, mobile?, state?, district? }
router.post("/verify-otp", authenticateToken, async (req, res) => {
  try {
    const { txnId, otp, ...profileData } = req.body;
    if (!txnId || !otp) {
      return res.status(400).json({ error: "txnId and otp are required" });
    }

    if (isLive()) {
      return res.status(503).json({ error: "Live ABDM mode not yet configured" });
    }

    const result = await local.verifyOtpAndRegister(req.user.id, txnId, otp, profileData);
    res.status(result.isNew ? 201 : 200).json({ ...result, mode: "local" });
  } catch (err) {
    console.error("verify-otp error:", err.message);
    res.status(400).json({ error: err.message });
  }
});

// ─── POST /api/abha/link ──────────────────────────────────────────────────
// Body: { abhaNumber?, abhaAddress?, name?, mobile? }
router.post("/link", authenticateToken, async (req, res) => {
  try {
    const { abhaNumber, abhaAddress, name, mobile } = req.body;
    if (!abhaNumber && !abhaAddress) {
      return res.status(400).json({ error: "Provide abhaNumber or abhaAddress" });
    }

    const result = await local.linkAbha(req.user.id, { abhaNumber, abhaAddress, name, mobile });
    res.json({ ...result, mode: isLive() ? "live" : "local" });
  } catch (err) {
    console.error("link error:", err.message);
    res.status(400).json({ error: err.message });
  }
});

// ─── GET /api/abha/profile ────────────────────────────────────────────────
router.get("/profile", authenticateToken, async (req, res) => {
  try {
    const profile = await local.getProfile(req.user.id);
    if (!profile) {
      return res.status(404).json({ error: "No ABHA profile linked to this account" });
    }
    res.json({ data: profile, mode: isLive() ? "live" : "local" });
  } catch (err) {
    console.error("get profile error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/abha/consent ───────────────────────────────────────────────
// Body: { dateFrom?, dateTo?, purpose?, hipId? }
router.post("/consent", authenticateToken, async (req, res) => {
  try {
    const result = await local.requestConsent(req.user.id, req.body);
    res.json({ ...result, mode: isLive() ? "live" : "local" });
  } catch (err) {
    console.error("consent error:", err.message);
    res.status(400).json({ error: err.message });
  }
});

// ─── GET /api/abha/consents ───────────────────────────────────────────────
router.get("/consents", authenticateToken, async (req, res) => {
  try {
    const consents = await local.getConsents(req.user.id);
    res.json({ data: consents, mode: isLive() ? "live" : "local" });
  } catch (err) {
    console.error("get consents error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/abha/health-info/request ──────────────────────────────────
// Body: { consentId }
router.post("/health-info/request", authenticateToken, async (req, res) => {
  try {
    const { consentId } = req.body;
    if (!consentId) return res.status(400).json({ error: "consentId is required" });

    const result = await local.fetchRecordsForConsent(req.user.id, consentId);
    res.json({ ...result, mode: isLive() ? "live" : "local" });
  } catch (err) {
    console.error("health-info request error:", err.message);
    res.status(400).json({ error: err.message });
  }
});

// ─── GET /api/abha/records ────────────────────────────────────────────────
router.get("/records", authenticateToken, async (req, res) => {
  try {
    const records = await local.getAbhaRecords(req.user.id);
    res.json({ data: records, mode: isLive() ? "live" : "local" });
  } catch (err) {
    console.error("get records error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/abha/events ─────────────────────────────────────────────────
// Development helper — shows event queue history for current user
router.get("/events", authenticateToken, async (req, res) => {
  try {
    const events = await local.getEventHistory(req.user.id);
    res.json({ data: events });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ABDM Webhooks (live mode only) ──────────────────────────────────────

// POST /api/abha/consent/notify — ABDM calls this when patient approves/denies
router.post("/consent/notify", async (req, res) => {
  try {
    const { notification } = req.body || {};
    if (notification?.consentRequestId) {
      const db = require("../config/database");
      const { status, consentArtefacts, consentRequestId } = notification;
      await db.run(
        `UPDATE abha_consents SET status=?, updated_at=datetime('now') WHERE consent_request_id=?`,
        [status || "GRANTED", consentRequestId]
      );
      if (Array.isArray(consentArtefacts)) {
        for (const art of consentArtefacts) {
          await db.run(
            `UPDATE abha_consents SET consent_artefact_id=? WHERE consent_request_id=?`,
            [art.id, consentRequestId]
          );
        }
      }
    }
    res.status(202).json({ message: "Received" });
  } catch (err) {
    console.error("consent notify error:", err.message);
    res.status(202).json({ message: "Received" }); // Always 202 to ABDM
  }
});

// POST /api/abha/health-info/transfer — ABDM pushes encrypted FHIR bundles here
router.post("/health-info/transfer", async (req, res) => {
  try {
    const { entries, transactionId } = req.body || {};
    if (Array.isArray(entries)) {
      const db     = require("../config/database");
      const crypto = require("crypto");
      for (const entry of entries) {
        await db.run(
          `INSERT INTO abha_health_records
             (id, user_id, fhir_bundle, record_type, care_context_ref, hip_id, status)
           VALUES (?,
             (SELECT user_id FROM abha_consents WHERE consent_request_id=? LIMIT 1),
             ?, ?, ?, ?, 'live')`,
          [
            crypto.randomBytes(16).toString("hex"),
            transactionId || "",
            JSON.stringify(entry.content || {}),
            entry.careContextReference || "HealthDocumentRecord",
            entry.careContextReference || null,
            entry.hipId || null,
          ]
        );
      }
    }
    res.status(202).json({ message: "Received" });
  } catch (err) {
    console.error("health-info transfer error:", err.message);
    res.status(202).json({ message: "Received" });
  }
});

module.exports = router;
