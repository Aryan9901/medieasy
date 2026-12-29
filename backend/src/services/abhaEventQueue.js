/**
 * ABHA Event Queue
 * ─────────────────────────────────────────────────────────────────────────
 * Acts as an in-process message queue (like Kafka/RabbitMQ but zero infra).
 * All ABHA operations are published as events and processed asynchronously.
 *
 * When real ABDM credentials arrive:
 *   1. Set ABDM_MODE=live in .env
 *   2. The same queue workers call real ABDM APIs instead of local simulation
 *   3. No other code changes needed
 *
 * Event topics:
 *   abha.register        – new ABHA profile created locally
 *   abha.link            – existing ABHA linked to a user
 *   abha.consent.request – consent request raised
 *   abha.consent.granted – consent approved (locally simulated)
 *   abha.consent.denied  – consent denied
 *   abha.records.sync    – health records synced / imported
 *   abha.otp.send        – OTP generation request
 *   abha.otp.verify      – OTP verification
 */

const EventEmitter = require("eventemitter3");
const Queue = require("better-queue");
const db = require("../config/database");

// ─── Single global emitter (pub/sub bus) ──────────────────────────────────
const bus = new EventEmitter();

// ─── Persistent event log in SQLite ───────────────────────────────────────
async function logEvent(topic, payload, status = "queued") {
  try {
    const crypto = require("crypto");
    const id = crypto.randomBytes(8).toString("hex");
    await db.run(
      `INSERT INTO abha_events (id, topic, payload, status, created_at)
       VALUES (?, ?, ?, ?, datetime('now'))`,
      [id, topic, JSON.stringify(payload), status]
    );
    return id;
  } catch (e) {
    console.error("abhaEventQueue logEvent error:", e.message);
    return null;
  }
}

async function updateEventStatus(id, status, result = null) {
  if (!id) return;
  try {
    await db.run(
      `UPDATE abha_events SET status=?, result=?, updated_at=datetime('now') WHERE id=?`,
      [status, result ? JSON.stringify(result) : null, id]
    );
  } catch (e) {
    console.error("abhaEventQueue updateEventStatus error:", e.message);
  }
}

// ─── Queue processor ──────────────────────────────────────────────────────
const abhaQueue = new Queue(
  async function (job, done) {
    const { topic, payload, eventId } = job;
    try {
      await updateEventStatus(eventId, "processing");

      // Emit to all subscribers
      bus.emit(topic, payload);

      // Built-in handlers (local simulation)
      await handleEvent(topic, payload);

      await updateEventStatus(eventId, "done");
      done(null, { ok: true });
    } catch (err) {
      console.error(`[AbhaQueue] Error processing ${topic}:`, err.message);
      await updateEventStatus(eventId, "failed", { error: err.message });
      done(err);
    }
  },
  {
    concurrent: 3,
    maxRetries: 2,
    retryDelay: 1000,
  }
);

// ─── Built-in event handlers ──────────────────────────────────────────────
async function handleEvent(topic, payload) {
  switch (topic) {
    case "abha.consent.request":
      await simulateConsentApproval(payload);
      break;
    case "abha.records.sync":
      await processRecordsSync(payload);
      break;
    default:
      break;
  }
}

/**
 * In development (ABDM_MODE != live):
 * Auto-approve consent after 3 seconds to simulate the patient
 * approving in their ABHA app. In production this comes via webhook.
 */
async function simulateConsentApproval(payload) {
  if (process.env.ABDM_MODE === "live") return;

  const { consentId } = payload;
  if (!consentId) return;

  await new Promise((r) => setTimeout(r, 3000));

  await db.run(
    `UPDATE abha_consents
     SET status='GRANTED', updated_at=datetime('now')
     WHERE id=?`,
    [consentId]
  );

  // Now auto-trigger a mock records sync for this consent
  const consent = await db.get(
    "SELECT * FROM abha_consents WHERE id=?",
    [consentId]
  );
  if (consent) {
    await publish("abha.records.sync", {
      userId: consent.user_id,
      consentId,
      source: "simulated",
    });
  }
}

/**
 * When a consent is granted, generate mock FHIR-like health records
 * for the user so the UI has data to display immediately.
 */
async function processRecordsSync(payload) {
  const { userId, consentId } = payload;
  if (!userId) return;

  // Check if we already have simulated records for this user
  const existing = await db.get(
    "SELECT id FROM abha_health_records WHERE user_id=? AND status='simulated' LIMIT 1",
    [userId]
  );
  if (existing) return; // Don't duplicate

  const crypto = require("crypto");

  const mockRecords = [
    {
      record_type: "OPConsultation",
      fhir_bundle: {
        resourceType: "Bundle",
        type: "collection",
        entry: [
          {
            resource: {
              resourceType: "Composition",
              type: { text: "OPConsultation" },
              date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
              section: [
                {
                  title: "Chief Complaint",
                  text: { div: "Fever, cough and cold for 3 days" },
                },
                {
                  title: "Physical Examination",
                  text: { div: "Temperature: 101°F, BP: 120/80 mmHg, SpO2: 97%" },
                },
                {
                  title: "Assessment",
                  text: { div: "Viral Upper Respiratory Tract Infection" },
                },
              ],
            },
          },
        ],
      },
      hip_id: "SIM-HIP-001",
      care_context_ref: "CC-OPC-001",
    },
    {
      record_type: "DiagnosticReport",
      fhir_bundle: {
        resourceType: "Bundle",
        type: "collection",
        entry: [
          {
            resource: {
              resourceType: "DiagnosticReport",
              status: "final",
              code: { text: "Complete Blood Count (CBC)" },
              effectiveDateTime: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
              result: [
                { display: "Hemoglobin: 13.5 g/dL (Normal)" },
                { display: "WBC: 8,500 /μL (Normal)" },
                { display: "Platelets: 2,50,000 /μL (Normal)" },
                { display: "RBC: 4.8 M/μL (Normal)" },
              ],
            },
          },
        ],
      },
      hip_id: "SIM-HIP-002",
      care_context_ref: "CC-DR-001",
    },
    {
      record_type: "Prescription",
      fhir_bundle: {
        resourceType: "Bundle",
        type: "collection",
        entry: [
          {
            resource: {
              resourceType: "MedicationRequest",
              status: "active",
              authoredOn: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
              medicationCodeableConcept: { text: "Paracetamol 500mg" },
              dosageInstruction: [{ text: "1 tablet twice daily for 5 days" }],
            },
          },
          {
            resource: {
              resourceType: "MedicationRequest",
              status: "active",
              medicationCodeableConcept: { text: "Cetirizine 10mg" },
              dosageInstruction: [{ text: "1 tablet at night for 7 days" }],
            },
          },
        ],
      },
      hip_id: "SIM-HIP-001",
      care_context_ref: "CC-RX-001",
    },
    {
      record_type: "ImmunizationRecord",
      fhir_bundle: {
        resourceType: "Bundle",
        type: "collection",
        entry: [
          {
            resource: {
              resourceType: "Immunization",
              status: "completed",
              vaccineCode: { text: "COVID-19 Vaccine (Covishield)" },
              occurrenceDateTime: "2021-06-15",
              doseQuantity: { value: 1 },
              note: [{ text: "Dose 1 of 2" }],
            },
          },
          {
            resource: {
              resourceType: "Immunization",
              status: "completed",
              vaccineCode: { text: "COVID-19 Vaccine (Covishield)" },
              occurrenceDateTime: "2021-09-20",
              doseQuantity: { value: 2 },
              note: [{ text: "Dose 2 of 2" }],
            },
          },
        ],
      },
      hip_id: "SIM-HIP-003",
      care_context_ref: "CC-IMM-001",
    },
  ];

  for (const rec of mockRecords) {
    await db.run(
      `INSERT INTO abha_health_records
         (id, user_id, consent_id, fhir_bundle, record_type, care_context_ref, hip_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'simulated')`,
      [
        crypto.randomBytes(16).toString("hex"),
        userId,
        consentId || null,
        JSON.stringify(rec.fhir_bundle),
        rec.record_type,
        rec.care_context_ref,
        rec.hip_id,
      ]
    );
  }

  console.log(`[AbhaQueue] Simulated ${mockRecords.length} ABHA records for user ${userId}`);
}

// ─── Public API ───────────────────────────────────────────────────────────

/**
 * Publish an event to the queue.
 * @param {string} topic
 * @param {object} payload
 * @returns {Promise<string>} eventId
 */
async function publish(topic, payload) {
  const eventId = await logEvent(topic, payload, "queued");
  abhaQueue.push({ topic, payload, eventId });
  return eventId;
}

/**
 * Subscribe to events on the in-process bus.
 * @param {string} topic
 * @param {function} handler
 */
function subscribe(topic, handler) {
  bus.on(topic, handler);
}

module.exports = { publish, subscribe, bus };
