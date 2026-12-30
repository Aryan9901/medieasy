const express = require("express");
const router = express.Router();
const { authenticateToken } = require("../middleware/auth");
const db = require("../config/database");

const JITSI_BASE_URL = (process.env.JITSI_BASE_URL || "https://meet.ffmuc.net").replace(/\/+$/, "");

/**
 * Generate unique 10-character meeting ID (avoids ambiguous chars 0/O/1/I)
 */
function generateMeetingId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < 10; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Create a clean, anonymous-friendly Jitsi meeting link (no deprecated hash flags)
 */
function createJitsiLink(meetingId) {
  const cleanRoom = String(meetingId || "").trim().replace(/[^a-zA-Z0-9-_]/g, "");
  const roomName = cleanRoom.startsWith("medieasy-") ? cleanRoom : `medieasy-${cleanRoom}`;
  return `${JITSI_BASE_URL}/${roomName}`;
}

/**
 * Normalize legacy meet.jit.si links or deprecated #config.prejoinPageEnabled=false hashes
 * so existing appointments in SQLite open reliably without moderator/blank-screen issues.
 */
function normalizeMeetingLink(link) {
  if (!link) return link;
  const withoutHash = String(link).split("#")[0].trim();
  const legacyMatch = withoutHash.match(/^https?:\/\/meet\.jit\.si\/([a-zA-Z0-9-_]+)$/i);
  if (legacyMatch && !process.env.JITSI_BASE_URL) {
    return createJitsiLink(legacyMatch[1]);
  }
  return withoutHash;
}

function formatAppointment(apt) {
  if (!apt) return apt;
  return {
    ...apt,
    symptoms: safeParseArray(apt.symptoms),
    meeting_link: normalizeMeetingLink(apt.meeting_link),
  };
}

function safeParseArray(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Create a new appointment
 * POST /api/appointments
 */
router.post("/", authenticateToken, async (req, res) => {
  try {
    const { doctor_id, scheduled_at, notes, symptoms, customer_id } = req.body;

    // Validate required fields
    if (!doctor_id || !scheduled_at) {
      return res.status(400).json({
        error: "Doctor ID and scheduled time are required",
      });
    }

    // Verify doctor exists
    const doctor = await db.get(
      "SELECT id, name FROM users WHERE id = ? AND role = 'doctor'",
      [doctor_id]
    );
    if (!doctor) {
      return res.status(400).json({
        error: "Invalid doctor ID",
      });
    }

    // Generate unique ID for consultation
    const crypto = require("crypto");
    const consultationId = crypto.randomBytes(16).toString("hex");

    // Generate unique meeting link
    const meetingId = generateMeetingId();
    const meetingLink = createJitsiLink(meetingId);

    // Prepare symptoms data
    const symptomsJson = Array.isArray(symptoms)
      ? JSON.stringify(symptoms)
      : "[]";

    // Allow managers to schedule for a specific customer, otherwise use current user
    const targetCustomerId =
      req.user.role === "manager" && customer_id ? customer_id : req.user.id;

    // Insert appointment into database
    await db.run(
      `INSERT INTO consultations (id, customer_id, doctor_id, type, status, scheduled_at, duration, symptoms, notes, meeting_link)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        consultationId,
        targetCustomerId,
        doctor_id,
        "video",
        "scheduled",
        scheduled_at,
        30,
        symptomsJson,
        notes || "",
        meetingLink,
      ]
    );

    // Fetch the created appointment with doctor details
    const appointment = await db.get(
      `SELECT c.*,
              u_customer.name as customer_name,
              u_doctor.name as doctor_name
       FROM consultations c
       LEFT JOIN users u_customer ON c.customer_id = u_customer.id
       LEFT JOIN users u_doctor ON c.doctor_id = u_doctor.id
       WHERE c.id = ?`,
      [consultationId]
    );

    // Prepare response data
    const responseData = formatAppointment(appointment);

    res.status(201).json({
      message: "Appointment scheduled successfully",
      data: responseData,
    });
  } catch (error) {
    console.error("Error creating appointment:", error);
    res.status(500).json({
      error: "Failed to create appointment",
      ...(process.env.NODE_ENV === "development" && { details: error.message }),
    });
  }
});

/**
 * Get all appointments for the current user
 * GET /api/appointments
 */
router.get("/", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    // Filter appointments based on user role
    let query = `
      SELECT c.*,
             u_customer.name as customer_name,
             u_doctor.name as doctor_name
      FROM consultations c
      LEFT JOIN users u_customer ON c.customer_id = u_customer.id
      LEFT JOIN users u_doctor ON c.doctor_id = u_doctor.id
      WHERE 1=1
    `;

    const params = [];

    if (userRole === "doctor") {
      query += " AND c.doctor_id = ?";
      params.push(userId);
    } else if (userRole === "manager") {
      // Managers can see all appointments
      // No additional filter needed
    } else {
      query += " AND c.customer_id = ?";
      params.push(userId);
    }

    query += " ORDER BY c.scheduled_at DESC";

    const appointments = await db.all(query, params);

    // Parse JSON fields and normalize legacy Jitsi links
    const userAppointments = appointments.map(formatAppointment);

    res.json({
      data: userAppointments,
    });
  } catch (error) {
    console.error("Error fetching appointments:", error);
    res.status(500).json({
      error: "Failed to fetch appointments",
    });
  }
});

/**
 * Get a specific appointment by ID
 * GET /api/appointments/:id
 */
router.get("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const appointment = await db.get(
      `SELECT c.*,
              u_customer.name as customer_name,
              u_doctor.name as doctor_name
       FROM consultations c
       LEFT JOIN users u_customer ON c.customer_id = u_customer.id
       LEFT JOIN users u_doctor ON c.doctor_id = u_doctor.id
       WHERE c.id = ?`,
      [id]
    );

    if (!appointment) {
      return res.status(404).json({
        error: "Appointment not found",
      });
    }

    // Check if user has access to this appointment
    const userId = req.user.id;
    const hasAccess =
      appointment.doctor_id === userId || appointment.customer_id === userId;

    if (!hasAccess && req.user.role !== "manager") {
      return res.status(403).json({
        error: "Access denied",
      });
    }

    // Parse JSON fields and normalize legacy Jitsi link
    const responseData = formatAppointment(appointment);

    res.json({
      data: responseData,
    });
  } catch (error) {
    console.error("Error fetching appointment:", error);
    res.status(500).json({
      error: "Failed to fetch appointment",
    });
  }
});

/**
 * Update appointment status
 * PATCH /api/appointments/:id
 */
router.patch("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes, diagnosis, prescription, rating, feedback } = req.body;

    // Check if appointment exists
    const appointment = await db.get(
      "SELECT * FROM consultations WHERE id = ?",
      [id]
    );

    if (!appointment) {
      return res.status(404).json({
        error: "Appointment not found",
      });
    }

    // Verify ownership/role authorization
    const userId = req.user.id;
    const hasAccess =
      appointment.doctor_id === userId ||
      appointment.customer_id === userId ||
      req.user.role === "manager";

    if (!hasAccess) {
      return res.status(403).json({
        error: "Access denied",
      });
    }

    const VALID_STATUSES = ["scheduled", "ongoing", "completed", "cancelled"];
    // Build update query dynamically
    const updates = [];
    const params = [];

    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid appointment status" });
      }
      // Customers can only cancel their own appointments
      if (req.user.role === "customer" && status !== "cancelled") {
        return res.status(403).json({ error: "Only doctors or managers can set this status" });
      }
      updates.push("status = ?");
      params.push(status);
    }
    if (notes !== undefined) {
      updates.push("notes = ?");
      params.push(notes);
    }
    if (diagnosis !== undefined) {
      if (req.user.role === "customer") {
        return res.status(403).json({ error: "Only doctors or managers can update diagnosis" });
      }
      updates.push("diagnosis = ?");
      params.push(diagnosis);
    }
    if (prescription !== undefined) {
      if (req.user.role === "customer") {
        return res.status(403).json({ error: "Only doctors or managers can update prescription" });
      }
      updates.push("prescription = ?");
      params.push(prescription);
    }
    if (rating !== undefined) {
      const ratingNum = Number(rating);
      if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
        return res.status(400).json({ error: "Rating must be an integer between 1 and 5" });
      }
      updates.push("rating = ?");
      params.push(ratingNum);
    }
    if (feedback !== undefined) {
      updates.push("feedback = ?");
      params.push(feedback);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        error: "No fields to update",
      });
    }

    params.push(id);

    await db.run(
      `UPDATE consultations SET ${updates.join(", ")} WHERE id = ?`,
      params
    );

    // Fetch updated appointment
    const updatedAppointment = await db.get(
      `SELECT c.*,
              u_customer.name as customer_name,
              u_doctor.name as doctor_name
       FROM consultations c
       LEFT JOIN users u_customer ON c.customer_id = u_customer.id
       LEFT JOIN users u_doctor ON c.doctor_id = u_doctor.id
       WHERE c.id = ?`,
      [id]
    );

    res.json({
      message: "Appointment updated successfully",
      data: formatAppointment(updatedAppointment),
    });
  } catch (error) {
    console.error("Error updating appointment:", error);
    res.status(500).json({
      error: "Failed to update appointment",
    });
  }
});

/**
 * Delete/Cancel an appointment
 * DELETE /api/appointments/:id
 */
router.delete("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const appointment = await db.get(
      "SELECT * FROM consultations WHERE id = ?",
      [id]
    );

    if (!appointment) {
      return res.status(404).json({
        error: "Appointment not found",
      });
    }

    // Check if user has permission to delete
    const userId = req.user.id;
    const canDelete =
      appointment.customer_id === userId || req.user.role === "manager";

    if (!canDelete) {
      return res.status(403).json({
        error: "Access denied",
      });
    }

    // Delete appointment
    await db.run("DELETE FROM consultations WHERE id = ?", [id]);

    res.json({
      message: "Appointment cancelled successfully",
    });
  } catch (error) {
    console.error("Error deleting appointment:", error);
    res.status(500).json({
      error: "Failed to delete appointment",
    });
  }
});

module.exports = router;
