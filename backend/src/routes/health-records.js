/**
 * Health Records API
 * POST   /api/health-records            – upload a new record (with optional file)
 * GET    /api/health-records            – list all records for the current user
 * GET    /api/health-records/:id        – get a single record
 * PUT    /api/health-records/:id        – update title/description/data
 * DELETE /api/health-records/:id        – delete a record
 * GET    /api/health-records/:id/extract – AI-extracted summary of the record
 */

const express = require("express");
const router = express.Router();
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { authenticateToken } = require("../middleware/auth");
const db = require("../config/database");

// ─── Multer configuration ──────────────────────────────────────────────────
const UPLOAD_DIR = path.join(__dirname, "../../../uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const unique = crypto.randomBytes(8).toString("hex");
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${unique}${ext}`);
  },
});

const FILE_SIZE_LIMIT = parseInt(process.env.MAX_FILE_SIZE || "10485760", 10);
const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const upload = multer({
  storage,
  limits: { fileSize: FILE_SIZE_LIMIT },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not allowed`));
    }
  },
});

// ─── Gemini helper ─────────────────────────────────────────────────────────
let genAI = null;
function getGenAI() {
  if (!genAI && process.env.GOOGLE_AI_API_KEY) {
    genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY);
  }
  return genAI;
}

async function extractHealthInfo(record) {
  const ai = getGenAI();
  if (!ai) {
    return {
      summary: "AI extraction unavailable – configure GOOGLE_AI_API_KEY.",
      conditions: [],
      medications: [],
      vitals: {},
      followUp: null,
    };
  }

  const model = ai.getGenerativeModel({ model: "gemini-1.5-flash" });

  const context = JSON.stringify({
    type: record.type,
    title: record.title,
    description: record.description,
    data: record.data,
  });

  const prompt = `You are a clinical summarizer. Extract structured medical information from the health record below and return ONLY valid JSON.

Health Record:
${context}

Return exactly this JSON structure (no markdown, no extra text):
{
  "summary": "2-3 sentence plain-language summary",
  "conditions": ["list of diagnosed conditions"],
  "medications": ["list of medications if any"],
  "vitals": { "key": "value" },
  "followUp": "follow-up instructions or null",
  "severity": "low|medium|high",
  "keyFindings": ["important clinical findings"]
}`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    // Strip any markdown code fences if model adds them
    const clean = text.replace(/^```[a-z]*\n?/, "").replace(/\n?```$/, "");
    return JSON.parse(clean);
  } catch (err) {
    console.error("Gemini extraction error:", err.message);
    return {
      summary: record.description || "No description available.",
      conditions: [],
      medications: [],
      vitals: {},
      followUp: null,
      severity: "low",
      keyFindings: [],
    };
  }
}

// ─── POST /api/health-records ──────────────────────────────────────────────
router.post(
  "/",
  authenticateToken,
  upload.array("attachments", 5),
  async (req, res) => {
    try {
      const {
        type = "consultation",
        title,
        description,
        consultation_id,
        data,
      } = req.body;

      if (!title) {
        return res.status(400).json({ error: "Title is required" });
      }

      const VALID_TYPES = [
        "consultation",
        "symptom_check",
        "prescription",
        "lab_report",
        "vaccination",
        "imaging",
        "discharge_summary",
        "other",
      ];
      if (!VALID_TYPES.includes(type)) {
        return res.status(400).json({ error: "Invalid record type" });
      }

      // Collect uploaded file paths
      const attachments = (req.files || []).map((f) =>
        path.join("uploads", f.filename)
      );

      let parsedData = {};
      if (data) {
        try {
          parsedData = typeof data === "string" ? JSON.parse(data) : data;
        } catch {
          parsedData = { raw: data };
        }
      }

      const id = crypto.randomBytes(16).toString("hex");

      await db.run(
        `INSERT INTO health_records
           (id, customer_id, consultation_id, type, title, description, data, attachments)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          req.user.id,
          consultation_id || null,
          type,
          title,
          description || null,
          JSON.stringify(parsedData),
          JSON.stringify(attachments),
        ]
      );

      const record = await db.get(
        "SELECT * FROM health_records WHERE id = ?",
        [id]
      );

      res.status(201).json({
        message: "Health record created successfully",
        data: parseRecord(record),
      });
    } catch (err) {
      console.error("Create health record error:", err);
      res.status(500).json({ error: "Failed to create health record" });
    }
  }
);

// ─── GET /api/health-records ───────────────────────────────────────────────
router.get("/", authenticateToken, async (req, res) => {
  try {
    const { type, search, limit = 50, offset = 0 } = req.query;

    let query = `SELECT hr.*,
                        c.scheduled_at as consultation_date,
                        u_doc.name as doctor_name
                 FROM health_records hr
                 LEFT JOIN consultations c ON hr.consultation_id = c.id
                 LEFT JOIN users u_doc ON c.doctor_id = u_doc.id
                 WHERE hr.customer_id = ?`;
    const params = [req.user.id];

    if (type) {
      query += " AND hr.type = ?";
      params.push(type);
    }

    if (search) {
      query += " AND (hr.title LIKE ? OR hr.description LIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }

    query += " ORDER BY hr.created_at DESC LIMIT ? OFFSET ?";
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const records = await db.all(query, params);

    // Count total for pagination
    let countQuery =
      "SELECT COUNT(*) as total FROM health_records WHERE customer_id = ?";
    const countParams = [req.user.id];
    if (type) {
      countQuery += " AND type = ?";
      countParams.push(type);
    }
    const { total } = await db.get(countQuery, countParams);

    res.json({
      data: records.map(parseRecord),
      pagination: {
        total,
        limit: parseInt(limit, 10),
        offset: parseInt(offset, 10),
      },
    });
  } catch (err) {
    console.error("Fetch health records error:", err);
    res.status(500).json({ error: "Failed to fetch health records" });
  }
});

// ─── GET /api/health-records/:id ──────────────────────────────────────────
router.get("/:id", authenticateToken, async (req, res) => {
  try {
    const record = await db.get(
      "SELECT * FROM health_records WHERE id = ? AND customer_id = ?",
      [req.params.id, req.user.id]
    );

    if (!record) return res.status(404).json({ error: "Record not found" });

    res.json({ data: parseRecord(record) });
  } catch (err) {
    console.error("Fetch single record error:", err);
    res.status(500).json({ error: "Failed to fetch health record" });
  }
});

// ─── PUT /api/health-records/:id ──────────────────────────────────────────
router.put(
  "/:id",
  authenticateToken,
  upload.array("attachments", 5),
  async (req, res) => {
    try {
      const existing = await db.get(
        "SELECT * FROM health_records WHERE id = ? AND customer_id = ?",
        [req.params.id, req.user.id]
      );
      if (!existing) return res.status(404).json({ error: "Record not found" });

      const { title, description, data } = req.body;

      const updates = [];
      const params = [];

      if (title) {
        updates.push("title = ?");
        params.push(title);
      }
      if (description !== undefined) {
        updates.push("description = ?");
        params.push(description);
      }
      if (data !== undefined) {
        let parsedData;
        try {
          parsedData =
            typeof data === "string" ? JSON.parse(data) : data;
        } catch {
          parsedData = { raw: data };
        }
        updates.push("data = ?");
        params.push(JSON.stringify(parsedData));
      }

      // Merge new uploads with existing attachments
      if (req.files && req.files.length > 0) {
        const existingAttachments = JSON.parse(
          existing.attachments || "[]"
        );
        const newAttachments = req.files.map((f) =>
          path.join("uploads", f.filename)
        );
        updates.push("attachments = ?");
        params.push(
          JSON.stringify([...existingAttachments, ...newAttachments])
        );
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: "No fields to update" });
      }

      params.push(req.params.id);
      await db.run(
        `UPDATE health_records SET ${updates.join(", ")} WHERE id = ?`,
        params
      );

      const updated = await db.get(
        "SELECT * FROM health_records WHERE id = ?",
        [req.params.id]
      );

      res.json({
        message: "Health record updated successfully",
        data: parseRecord(updated),
      });
    } catch (err) {
      console.error("Update health record error:", err);
      res.status(500).json({ error: "Failed to update health record" });
    }
  }
);

// ─── DELETE /api/health-records/:id ───────────────────────────────────────
router.delete("/:id", authenticateToken, async (req, res) => {
  try {
    const record = await db.get(
      "SELECT * FROM health_records WHERE id = ? AND customer_id = ?",
      [req.params.id, req.user.id]
    );
    if (!record) return res.status(404).json({ error: "Record not found" });

    // Delete uploaded files from disk
    const attachments = JSON.parse(record.attachments || "[]");
    for (const att of attachments) {
      const full = path.join(__dirname, "../../../", att);
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }

    await db.run("DELETE FROM health_records WHERE id = ?", [req.params.id]);

    res.json({ message: "Health record deleted successfully" });
  } catch (err) {
    console.error("Delete health record error:", err);
    res.status(500).json({ error: "Failed to delete health record" });
  }
});

// ─── GET /api/health-records/:id/extract ──────────────────────────────────
router.get("/:id/extract", authenticateToken, async (req, res) => {
  try {
    const record = await db.get(
      "SELECT * FROM health_records WHERE id = ? AND customer_id = ?",
      [req.params.id, req.user.id]
    );
    if (!record) return res.status(404).json({ error: "Record not found" });

    const parsed = parseRecord(record);
    const extraction = await extractHealthInfo(parsed);

    res.json({
      data: {
        record: parsed,
        extraction,
      },
    });
  } catch (err) {
    console.error("Extract health info error:", err);
    res.status(500).json({ error: "Failed to extract health information" });
  }
});

// ─── Serve uploaded files ──────────────────────────────────────────────────
router.get("/file/:filename", authenticateToken, (req, res) => {
  const filename = path.basename(req.params.filename); // prevent path traversal
  const filePath = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }
  res.sendFile(filePath);
});

// ─── Helper ───────────────────────────────────────────────────────────────
function parseRecord(record) {
  return {
    ...record,
    data: safeParseJSON(record.data, {}),
    attachments: safeParseJSON(record.attachments, []),
  };
}

function safeParseJSON(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

module.exports = router;
