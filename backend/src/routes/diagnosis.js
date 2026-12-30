const express = require("express");
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
const { GoogleGenerativeAI } = require("@google/generative-ai");
const router = express.Router();
const dotenv = require('dotenv');
dotenv.config();

const HF_MODEL = "google/flan-t5-small";

function buildFallbackDiagnosis(symptomsText, age) {
  const s = String(symptomsText || "").toLowerCase();
  const possibleConditions = [];
  const recommendations = [];
  let severity = "low";
  let urgency = "Monitor symptoms and consult a doctor if they persist";
  let shouldSeeDoctor = false;

  if (s.includes("chest pain") || s.includes("shortness of breath") || s.includes("difficulty breathing") || s.includes("unconscious") || s.includes("severe bleeding")) {
    severity = "emergency";
    shouldSeeDoctor = true;
    urgency = "Seek immediate emergency medical attention or call 108";
    possibleConditions.push("Potential cardiac or respiratory emergency");
    recommendations.push("Call 108 (Ambulance) immediately");
    recommendations.push("Do not exert yourself; stay calm and wait for help");
  } else {
    if (s.includes("fever") || s.includes("temperature")) {
      possibleConditions.push("Viral infection", "Seasonal flu");
      recommendations.push("Rest well and drink plenty of fluids/ORS");
      recommendations.push("Monitor temperature regularly");
      severity = severity === "low" ? "medium" : severity;
      shouldSeeDoctor = true;
    }
    if (s.includes("cough") || s.includes("cold") || s.includes("throat")) {
      possibleConditions.push("Upper respiratory tract infection", "Allergic rhinitis");
      recommendations.push("Warm saline gargles and steam inhalation");
      recommendations.push("Avoid cold beverages and smoke");
      severity = severity === "low" ? "medium" : severity;
    }
    if (s.includes("headache") || s.includes("migraine")) {
      possibleConditions.push("Tension headache", "Dehydration");
      recommendations.push("Stay hydrated and rest in a quiet, dark room");
    }
    if (s.includes("stomach") || s.includes("nausea") || s.includes("vomit") || s.includes("diarrhea")) {
      possibleConditions.push("Acute gastroenteritis", "Indigestion");
      recommendations.push("Sip ORS (Oral Rehydration Solution) frequently");
      recommendations.push("Eat light, bland foods like rice or bananas");
      severity = severity === "low" ? "medium" : severity;
      shouldSeeDoctor = true;
    }
    if (s.includes("rash") || s.includes("itch") || s.includes("skin")) {
      possibleConditions.push("Allergic skin reaction", "Fungal or bacterial irritation");
      recommendations.push("Keep the area clean and dry; avoid scratching");
    }
    if (Number(age) >= 60 || Number(age) <= 5) {
      shouldSeeDoctor = true;
      if (severity === "low") severity = "medium";
      recommendations.push("Higher caution advised for children and older adults — consult a doctor promptly");
    }
  }

  if (possibleConditions.length === 0) {
    possibleConditions.push("General malaise — clinical evaluation recommended");
    shouldSeeDoctor = true;
    severity = "medium";
  }

  if (recommendations.length === 0) {
    recommendations.push("Please consult a qualified healthcare professional for proper evaluation");
    recommendations.push("Maintain hydration and adequate rest while monitoring symptoms");
  }

  if (severity === "medium") {
    urgency = "Book a teleconsultation with a doctor within 24–48 hours if symptoms persist or worsen";
  } else if (severity === "high") {
    urgency = "Consult a doctor as soon as possible today";
  }

  return {
    severity,
    possibleConditions: [...new Set(possibleConditions)].slice(0, 4),
    recommendations: [...new Set(recommendations)].slice(0, 5),
    urgency,
    shouldSeeDoctor,
    source: "rule_based_fallback",
  };
}

function extractJsonFromText(text) {
  if (!text) return null;
  const clean = String(text).replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
  const match = clean.match(/\{[\s\S]*\}/);
  if (!match) return null;
  const parsed = JSON.parse(match[0]);
  const validSeverities = ["low", "medium", "high", "emergency"];
  return {
    severity: validSeverities.includes(parsed.severity) ? parsed.severity : "medium",
    possibleConditions: Array.isArray(parsed.possibleConditions) ? parsed.possibleConditions : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    urgency: typeof parsed.urgency === "string" ? parsed.urgency : "Medical consultation recommended",
    shouldSeeDoctor: typeof parsed.shouldSeeDoctor === "boolean" ? parsed.shouldSeeDoctor : true,
  };
}

router.post("/getDiagnosis", async (req, res) => {
  try {
    const { age, gender, symptoms } = req.body || {};

    if (!symptoms || !String(symptoms).trim()) {
      return res.status(400).json({ error: "Symptoms are required" });
    }

    const prompt = `
You are a medical AI assistant for rural healthcare in India.
Analyze the patient's details and give a structured JSON response.

Patient Details:
- Age: ${age || "unknown"}
- Gender: ${gender || "unknown"}
- Symptoms: ${String(symptoms).trim()}

Return response ONLY in this JSON format (no markdown, no extra text):
{
  "severity": "low|medium|high|emergency",
  "possibleConditions": ["condition1", "condition2"],
  "recommendations": ["recommendation1", "recommendation2"],
  "urgency": "brief urgency description",
  "shouldSeeDoctor": true
}
    `;

    // 1. Try Google Gemini if configured
    if (process.env.GOOGLE_AI_API_KEY) {
      try {
        const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const result = await model.generateContent(prompt);
        const parsed = extractJsonFromText(result.response.text());
        if (parsed && parsed.possibleConditions.length > 0) {
          return res.json({ diagnosis: { ...parsed, source: "gemini" } });
        }
      } catch (err) {
        console.warn("Gemini diagnosis failed, trying fallback:", err.message);
      }
    }

    // 2. Try HuggingFace if configured
    if (process.env.HF_API_KEY) {
      try {
        const response = await fetch(`https://api-inference.huggingface.co/models/${HF_MODEL}`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.HF_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ inputs: prompt }),
        });

        if (response.ok) {
          const rawText = await response.text();
          let text = rawText;
          try {
            const jsonResult = JSON.parse(rawText);
            if (Array.isArray(jsonResult)) {
              text = jsonResult.map((r) => r.generated_text || r.text || "").join(" ");
            } else if (jsonResult?.generated_text) {
              text = jsonResult.generated_text;
            } else if (jsonResult?.text) {
              text = jsonResult.text;
            }
          } catch {
            // keep rawText
          }
          const parsed = extractJsonFromText(text);
          if (parsed && parsed.possibleConditions.length > 0) {
            return res.json({ diagnosis: { ...parsed, source: "huggingface" } });
          }
        }
      } catch (err) {
        console.warn("HF diagnosis failed, using local fallback:", err.message);
      }
    }

    // 3. Always return safe structured fallback so the feature stays functional
    const fallback = buildFallbackDiagnosis(symptoms, age);
    res.json({ diagnosis: fallback });
  } catch (error) {
    console.error("Diagnosis Error:", error);
    res.status(500).json({ error: "Failed to get diagnosis" });
  }
});

module.exports = router;
