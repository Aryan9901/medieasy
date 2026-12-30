const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const db = require('../config/database');

/**
 * Get all doctors
 * GET /api/doctors
 */
router.get('/', async (req, res) => {
  try {
    const { available, specialization } = req.query;

    // Build SQL query
    let sql = `
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.location,
        d.specialization,
        d.experience,
        d.languages,
        d.availability as available,
        d.rating,
        d.consultation_fee,
        d.license_number,
        d.verified,
        d.bio
      FROM users u
      INNER JOIN doctors d ON u.id = d.id
      WHERE u.role = 'doctor'
    `;

    const params = [];

    // Filter by availability if specified
    if (available !== undefined) {
      const isAvailable = available === 'true' ? 1 : 0;
      sql += ` AND d.availability = ?`;
      params.push(isAvailable);
    }

    // Filter by specialization if specified
    if (specialization) {
      sql += ` AND d.specialization LIKE ?`;
      params.push(`%${specialization}%`);
    }

    sql += ` ORDER BY d.rating DESC, u.name ASC`;

    const doctors = await db.all(sql, params);

    // Parse JSON fields
    const formattedDoctors = doctors.map(doc => {
      let languages = ['English'];
      try {
        if (doc.languages && doc.languages !== '[object Object]') {
          languages = JSON.parse(doc.languages);
        }
      } catch (e) {
        console.warn(`Invalid JSON in languages for doctor ${doc.id}:`, doc.languages);
      }

      return {
        id: doc.id,
        name: doc.name,
        email: doc.email,
        phone: doc.phone,
        location: doc.location,
        specialization: doc.specialization,
        experience: `${doc.experience} years`,
        languages,
        available: doc.available === 1,
        rating: doc.rating || 0,
        consultation_fee: doc.consultation_fee || 0,
        license_number: doc.license_number,
        verified: doc.verified === 1,
        bio: doc.bio
      };
    });

    res.json({
      data: formattedDoctors
    });
  } catch (error) {
    console.error('Error fetching doctors:', error);
    res.status(500).json({
      error: 'Failed to fetch doctors'
    });
  }
});

/**
 * Get a specific doctor by ID
 * GET /api/doctors/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const sql = `
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.location,
        d.specialization,
        d.experience,
        d.languages,
        d.availability as available,
        d.rating,
        d.consultation_fee,
        d.license_number,
        d.verified,
        d.bio,
        d.education,
        d.certifications,
        d.working_hours
      FROM users u
      INNER JOIN doctors d ON u.id = d.id
      WHERE u.id = ? AND u.role = 'doctor'
    `;

    const doctor = await db.get(sql, [id]);

    if (!doctor) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    // Format response - safely parse JSON fields
    let languages = ['English'];
    let education = [];
    let certifications = [];
    let working_hours = {};

    try {
      if (doctor.languages && doctor.languages !== '[object Object]') {
        languages = JSON.parse(doctor.languages);
      }
    } catch (e) {
      console.warn(`Invalid JSON in languages for doctor ${doctor.id}`);
    }

    try {
      if (doctor.education && doctor.education !== '[object Object]') {
        education = JSON.parse(doctor.education);
      }
    } catch (e) {
      console.warn(`Invalid JSON in education for doctor ${doctor.id}`);
    }

    try {
      if (doctor.certifications && doctor.certifications !== '[object Object]') {
        certifications = JSON.parse(doctor.certifications);
      }
    } catch (e) {
      console.warn(`Invalid JSON in certifications for doctor ${doctor.id}`);
    }

    try {
      if (doctor.working_hours && doctor.working_hours !== '[object Object]') {
        working_hours = JSON.parse(doctor.working_hours);
      }
    } catch (e) {
      console.warn(`Invalid JSON in working_hours for doctor ${doctor.id}`);
    }

    const formattedDoctor = {
      id: doctor.id,
      name: doctor.name,
      email: doctor.email,
      phone: doctor.phone,
      location: doctor.location,
      specialization: doctor.specialization,
      experience: `${doctor.experience} years`,
      languages,
      available: doctor.available === 1,
      rating: doctor.rating || 0,
      consultation_fee: doctor.consultation_fee || 0,
      license_number: doctor.license_number,
      verified: doctor.verified === 1,
      bio: doctor.bio,
      education,
      certifications,
      working_hours
    };

    res.json({
      data: formattedDoctor
    });
  } catch (error) {
    console.error('Error fetching doctor:', error);
    res.status(500).json({
      error: 'Failed to fetch doctor'
    });
  }
});

/**
 * Add a new doctor (Manager only)
 * POST /api/doctors
 */
router.post('/', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'manager') {
      return res.status(403).json({
        error: 'Only managers can add doctors'
      });
    }

    const {
      name,
      email,
      password,
      phone,
      location,
      specialization,
      experience = 0,
      languages = ['en', 'hi'],
      consultation_fee = 500,
      license_number,
      bio = '',
      available = true,
      verified = true,
    } = req.body;

    if (!name || !specialization) {
      return res.status(400).json({
        error: 'Name and specialization are required'
      });
    }

    const crypto = require('crypto');
    const AuthUtils = require('../utils/auth');

    const doctorId = crypto.randomBytes(16).toString('hex');
    const safeSlug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'doctor';
    const doctorEmail = email ? String(email).trim().toLowerCase() : `${safeSlug}.${doctorId.slice(0, 6)}@medieasy.local`;

    const existingEmail = await db.get('SELECT id FROM users WHERE email = ?', [doctorEmail]);
    if (existingEmail) {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }

    const tempPassword = password && String(password).length >= 6 ? String(password) : 'Doctor@1234';
    const passwordHash = await AuthUtils.hashPassword(tempPassword);
    const expNum = typeof experience === 'number' ? experience : parseInt(String(experience), 10) || 0;
    const feeNum = typeof consultation_fee === 'number' ? consultation_fee : parseInt(String(consultation_fee), 10) || 0;
    const langsArr = Array.isArray(languages)
      ? languages
      : String(languages || 'en').split(',').map((l) => l.trim()).filter(Boolean);
    const licenseVal = license_number && String(license_number).trim()
      ? String(license_number).trim()
      : null;

    await db.run(
      `INSERT INTO users (id, email, password_hash, name, phone, location, language, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 'en', 'doctor', 1)`,
      [doctorId, doctorEmail, passwordHash, String(name).trim(), phone || null, location || null]
    );

    await db.run(
      `INSERT INTO doctors
         (id, email, name, phone, location, role, specialization, experience, languages,
          availability, rating, consultation_fee, license_number, verified, bio)
       VALUES (?, ?, ?, ?, ?, 'doctor', ?, ?, ?, ?, 0.0, ?, ?, ?, ?)`,
      [
        doctorId,
        doctorEmail,
        String(name).trim(),
        phone || null,
        location || null,
        String(specialization).trim(),
        expNum,
        JSON.stringify(langsArr.length ? langsArr : ['en']),
        available ? 1 : 0,
        feeNum,
        licenseVal,
        verified ? 1 : 0,
        bio || null,
      ]
    );

    const newDoctor = {
      id: doctorId,
      name: String(name).trim(),
      email: doctorEmail,
      phone: phone || null,
      location: location || null,
      specialization: String(specialization).trim(),
      experience: `${expNum} years`,
      languages: langsArr.length ? langsArr : ['en'],
      available: Boolean(available),
      rating: 0,
      consultation_fee: feeNum,
      license_number: licenseVal,
      verified: Boolean(verified),
      bio: bio || null,
    };

    res.status(201).json({
      message: 'Doctor added successfully',
      data: newDoctor
    });
  } catch (error) {
    console.error('Error adding doctor:', error);
    if (error.message && error.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'Email or license number already exists' });
    }
    res.status(500).json({
      error: 'Failed to add doctor'
    });
  }
});

/**
 * Update doctor profile/availability
 * PATCH /api/doctors/:id  (and PUT alias for backward compatibility)
 */
async function handleUpdateDoctor(req, res) {
  try {
    const { id } = req.params;

    if (req.user.role !== 'manager' && req.user.id !== id) {
      return res.status(403).json({
        error: 'Insufficient permissions to update this doctor'
      });
    }

    const existing = await db.get(
      `SELECT u.id, d.id as doctor_id
       FROM users u
       INNER JOIN doctors d ON u.id = d.id
       WHERE u.id = ? AND u.role = 'doctor'`,
      [id]
    );

    if (!existing) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    const {
      available,
      availability,
      rating,
      specialization,
      experience,
      consultation_fee,
      bio,
      languages,
      verified,
      phone,
      location,
      name,
    } = req.body;

    const docUpdates = [];
    const docParams = [];
    const userUpdates = [];
    const userParams = [];

    const availValue = available !== undefined ? available : availability;
    if (availValue !== undefined) {
      docUpdates.push('availability = ?');
      docParams.push(availValue ? 1 : 0);
    }
    if (rating !== undefined) {
      const ratingNum = Number(rating);
      if (Number.isNaN(ratingNum) || ratingNum < 0 || ratingNum > 5) {
        return res.status(400).json({ error: 'Rating must be between 0 and 5' });
      }
      docUpdates.push('rating = ?');
      docParams.push(ratingNum);
    }
    if (specialization !== undefined) {
      docUpdates.push('specialization = ?');
      docParams.push(String(specialization).trim());
    }
    if (experience !== undefined) {
      const expNum = typeof experience === 'number' ? experience : parseInt(String(experience), 10) || 0;
      docUpdates.push('experience = ?');
      docParams.push(expNum);
    }
    if (consultation_fee !== undefined) {
      const feeNum = typeof consultation_fee === 'number' ? consultation_fee : parseInt(String(consultation_fee), 10) || 0;
      docUpdates.push('consultation_fee = ?');
      docParams.push(feeNum);
    }
    if (bio !== undefined) {
      docUpdates.push('bio = ?');
      docParams.push(bio);
    }
    if (languages !== undefined) {
      const langsArr = Array.isArray(languages)
        ? languages
        : String(languages).split(',').map((l) => l.trim()).filter(Boolean);
      docUpdates.push('languages = ?');
      docParams.push(JSON.stringify(langsArr));
    }
    if (verified !== undefined && req.user.role === 'manager') {
      docUpdates.push('verified = ?');
      docParams.push(verified ? 1 : 0);
    }
    if (name !== undefined) {
      userUpdates.push('name = ?');
      userParams.push(String(name).trim());
      docUpdates.push('name = ?');
      docParams.push(String(name).trim());
    }
    if (phone !== undefined) {
      userUpdates.push('phone = ?');
      userParams.push(phone);
      docUpdates.push('phone = ?');
      docParams.push(phone);
    }
    if (location !== undefined) {
      userUpdates.push('location = ?');
      userParams.push(location);
      docUpdates.push('location = ?');
      docParams.push(location);
    }

    if (docUpdates.length === 0 && userUpdates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    if (docUpdates.length > 0) {
      docParams.push(id);
      await db.run(
        `UPDATE doctors SET ${docUpdates.join(', ')}, updated_at = datetime('now') WHERE id = ?`,
        docParams
      );
    }

    if (userUpdates.length > 0) {
      userParams.push(id);
      await db.run(
        `UPDATE users SET ${userUpdates.join(', ')}, updated_at = datetime('now') WHERE id = ?`,
        userParams
      );
    }

    const updated = await db.get(
      `SELECT u.id, u.name, u.email, u.phone, u.location,
              d.specialization, d.experience, d.languages,
              d.availability as available, d.rating, d.consultation_fee,
              d.license_number, d.verified, d.bio
       FROM users u
       INNER JOIN doctors d ON u.id = d.id
       WHERE u.id = ?`,
      [id]
    );

    let parsedLanguages = ['en'];
    try {
      parsedLanguages = updated.languages ? JSON.parse(updated.languages) : ['en'];
    } catch {
      parsedLanguages = ['en'];
    }

    res.json({
      message: 'Doctor updated successfully',
      data: {
        ...updated,
        experience: `${updated.experience} years`,
        languages: parsedLanguages,
        available: updated.available === 1,
        verified: updated.verified === 1,
      }
    });
  } catch (error) {
    console.error('Error updating doctor:', error);
    res.status(500).json({
      error: 'Failed to update doctor'
    });
  }
}

router.patch('/:id', authenticateToken, handleUpdateDoctor);
router.put('/:id', authenticateToken, handleUpdateDoctor);

/**
 * Delete a doctor (Manager only)
 * DELETE /api/doctors/:id
 */
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'manager') {
      return res.status(403).json({
        error: 'Only managers can delete doctors'
      });
    }

    const { id } = req.params;
    const existing = await db.get(
      "SELECT id FROM users WHERE id = ? AND role = 'doctor'",
      [id]
    );

    if (!existing) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    // Deleting user cascades to doctors, consultations, and sessions
    await db.run("DELETE FROM users WHERE id = ? AND role = 'doctor'", [id]);

    res.json({
      message: 'Doctor deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting doctor:', error);
    res.status(500).json({
      error: 'Failed to delete doctor'
    });
  }
});

module.exports = router;
