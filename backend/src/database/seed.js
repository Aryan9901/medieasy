/**
 * Database Seed Script
 * Resets and re-populates with clean dummy data for testing.
 * Run: node src/database/seed.js
 */

require('dotenv').config();
const db      = require('../config/database');
const bcrypt  = require('bcryptjs');
const crypto  = require('crypto');

function uid() { return crypto.randomBytes(16).toString('hex'); }
async function hash(pw) { return bcrypt.hash(pw, 10); }

async function seed() {
  console.log('🗑  Wiping existing data...');

  // Delete in FK-safe order
  await db.run('DELETE FROM abha_health_records');
  await db.run('DELETE FROM abha_consents');
  await db.run('DELETE FROM abha_events');
  await db.run('DELETE FROM abha_profiles');
  await db.run('DELETE FROM health_records');
  await db.run('DELETE FROM messages');
  await db.run('DELETE FROM notifications');
  await db.run('DELETE FROM user_sessions');
  await db.run('DELETE FROM consultations');
  await db.run('DELETE FROM doctors');
  await db.run('DELETE FROM users');

  console.log('✅ Database cleared\n');

  // ── Users ────────────────────────────────────────────────────────────────
  const pw = await hash('Test@1234');

  // Manager
  const managerId = uid();
  await db.run(
    `INSERT INTO users (id,email,password_hash,name,phone,age,gender,language,location,role)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [managerId,'admin@medieasy.com',pw,'Admin Manager','9000000001',35,'male','en','Mumbai','manager']
  );

  // Patients
  const patients = [
    { id: uid(), email: 'arjun@patient.com',  name: 'Arjun Kumar',   phone: '9111111101', age: 28, gender: 'male',   location: 'Delhi' },
    { id: uid(), email: 'priya@patient.com',  name: 'Priya Sharma',  phone: '9111111102', age: 34, gender: 'female', location: 'Mumbai' },
    { id: uid(), email: 'ravi@patient.com',   name: 'Ravi Verma',    phone: '9111111103', age: 45, gender: 'male',   location: 'Lucknow' },
    { id: uid(), email: 'sunita@patient.com', name: 'Sunita Devi',   phone: '9111111104', age: 52, gender: 'female', location: 'Patna' },
  ];

  for (const p of patients) {
    await db.run(
      `INSERT INTO users (id,email,password_hash,name,phone,age,gender,language,location,role)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [p.id, p.email, pw, p.name, p.phone, p.age, p.gender, 'en', p.location, 'customer']
    );
  }

  // Doctors
  const doctors = [
    {
      id: uid(), email: 'dr.mehta@medieasy.com', name: 'Dr. Rajesh Mehta',
      phone: '9222222201', age: 42, gender: 'male', location: 'Mumbai',
      spec: 'General Physician', exp: 15, fee: 500, license: 'MCI-2024-001',
      bio: 'Experienced general physician specialising in rural health management.',
    },
    {
      id: uid(), email: 'dr.patel@medieasy.com', name: 'Dr. Ananya Patel',
      phone: '9222222202', age: 38, gender: 'female', location: 'Ahmedabad',
      spec: 'Paediatrics', exp: 10, fee: 600, license: 'MCI-2024-002',
      bio: 'Paediatrician with a focus on child nutrition and rural immunisation programs.',
    },
    {
      id: uid(), email: 'dr.singh@medieasy.com', name: 'Dr. Harpreet Singh',
      phone: '9222222203', age: 50, gender: 'male', location: 'Chandigarh',
      spec: 'Cardiology', exp: 22, fee: 1000, license: 'MCI-2024-003',
      bio: 'Senior cardiologist with expertise in preventive cardiology and telemedicine.',
    },
    {
      id: uid(), email: 'dr.rao@medieasy.com', name: 'Dr. Lakshmi Rao',
      phone: '9222222204', age: 35, gender: 'female', location: 'Hyderabad',
      spec: 'Gynaecology', exp: 8, fee: 700, license: 'MCI-2024-004',
      bio: 'Gynaecologist focused on maternal health in underserved communities.',
    },
    {
      id: uid(), email: 'dr.khan@medieasy.com', name: 'Dr. Imran Khan',
      phone: '9222222205', age: 44, gender: 'male', location: 'Jaipur',
      spec: 'Orthopaedics', exp: 18, fee: 800, license: 'MCI-2024-005',
      bio: 'Orthopaedic surgeon offering teleconsultations for joint and bone conditions.',
    },
  ];

  for (const d of doctors) {
    // Insert into users first
    await db.run(
      `INSERT INTO users (id,email,password_hash,name,phone,age,gender,language,location,role)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [d.id, d.email, pw, d.name, d.phone, d.age, d.gender, 'en', d.location, 'doctor']
    );
    // Insert into doctors table
    await db.run(
      `INSERT INTO doctors
         (id,email,password_hash,name,phone,age,gender,role,language,location,
          specialization,experience,languages,availability,rating,consultation_fee,
          license_number,verified,bio,education,certifications,working_hours)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        d.id, d.email, pw, d.name, d.phone, d.age, d.gender, 'doctor', 'en', d.location,
        d.spec, d.exp,
        JSON.stringify(['en','hi']),
        1,                                    // available
        (4.0 + Math.random()).toFixed(1),     // rating 4.0–5.0
        d.fee,
        d.license,
        1,                                    // verified
        d.bio,
        JSON.stringify(['MBBS', 'MD – ' + d.spec]),
        JSON.stringify(['Telemedicine Certified', 'ABDM Registered']),
        JSON.stringify({ start: '09:00', end: '18:00', days: ['monday','tuesday','wednesday','thursday','friday','saturday'] }),
      ]
    );
  }

  // ── Consultations ────────────────────────────────────────────────────────
  const [pat0, pat1, pat2] = patients;
  const [doc0, doc1, doc2] = doctors;

  const consults = [
    {
      id: uid(), customerId: pat0.id, doctorId: doc0.id,
      status: 'completed', scheduled: '2026-11-15 10:00:00',
      symptoms: ['fever','headache','body ache'],
      diagnosis: 'Viral fever', prescription: 'Paracetamol 500mg twice daily for 5 days',
      notes: 'Patient advised rest and adequate hydration.', rating: 5,
    },
    {
      id: uid(), customerId: pat1.id, doctorId: doc1.id,
      status: 'completed', scheduled: '2026-11-20 11:00:00',
      symptoms: ['cough','cold','sore throat'],
      diagnosis: 'Upper respiratory tract infection',
      prescription: 'Cetirizine 10mg at night, steam inhalation',
      notes: 'Follow up in 7 days if no improvement.', rating: 4,
    },
    {
      id: uid(), customerId: pat2.id, doctorId: doc2.id,
      status: 'scheduled', scheduled: '2026-12-30 14:00:00',
      symptoms: ['chest pain','shortness of breath'],
      diagnosis: null, prescription: null,
      notes: 'ECG and lipid profile ordered before consultation.', rating: null,
    },
    {
      id: uid(), customerId: pat0.id, doctorId: doc1.id,
      status: 'scheduled', scheduled: '2026-12-31 09:30:00',
      symptoms: ['skin rash','itching'],
      diagnosis: null, prescription: null, notes: '', rating: null,
    },
  ];

  const jitsiBase = (process.env.JITSI_BASE_URL || 'https://meet.ffmuc.net').replace(/\/+$/, '');
  for (const c of consults) {
    const meetingId = Math.random().toString(36).substring(2, 12).toUpperCase();
    const meetingLink = `${jitsiBase}/medieasy-${meetingId}`;
    await db.run(
      `INSERT INTO consultations
         (id,customer_id,doctor_id,type,status,scheduled_at,duration,symptoms,
          diagnosis,prescription,notes,meeting_link,rating)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        c.id, c.customerId, c.doctorId, 'video', c.status, c.scheduled, 30,
        JSON.stringify(c.symptoms), c.diagnosis, c.prescription,
        c.notes, meetingLink, c.rating,
      ]
    );
  }

  // ── Health Records ───────────────────────────────────────────────────────
  const hrData = [
    {
      userId: pat0.id, type: 'lab_report', title: 'Complete Blood Count – Nov 2026',
      description: 'Routine CBC as part of annual health check.',
      data: { hemoglobin: '13.5 g/dL', wbc: '7,500 /μL', platelets: '2,40,000 /μL', rbc: '4.7 M/μL' },
    },
    {
      userId: pat0.id, type: 'prescription', title: 'Prescription – Viral Fever',
      description: 'Dr. Rajesh Mehta prescription after consultation on 15 Nov 2026.',
      data: { medications: ['Paracetamol 500mg', 'ORS Sachets'], duration: '5 days' },
    },
    {
      userId: pat1.id, type: 'vaccination', title: 'COVID-19 Booster Dose',
      description: 'Covishield booster administered at PHC Mumbai.',
      data: { vaccine: 'Covishield', dose: 'Booster', date: '2026-01-10', batch: 'CVS-2026-B01' },
    },
    {
      userId: pat2.id, type: 'imaging', title: 'ECG Report – Chest Pain Evaluation',
      description: 'ECG ordered by Dr. Harpreet Singh prior to cardiology consultation.',
      data: { result: 'Normal sinus rhythm', rate: '72 bpm', findings: 'No ST elevation' },
    },
  ];

  for (const r of hrData) {
    await db.run(
      `INSERT INTO health_records (id,customer_id,type,title,description,data,attachments)
       VALUES (?,?,?,?,?,?,?)`,
      [uid(), r.userId, r.type, r.title, r.description, JSON.stringify(r.data), '[]']
    );
  }

  // ── Done ─────────────────────────────────────────────────────────────────
  console.log('✅ Seed complete!\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  PASSWORD for all accounts: Test@1234');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log('  MANAGER');
  console.log('  ───────');
  console.log('  admin@medieasy.com        Admin Manager\n');

  console.log('  PATIENTS');
  console.log('  ────────');
  for (const p of patients) {
    console.log(`  ${p.email.padEnd(28)} ${p.name}`);
  }

  console.log('\n  DOCTORS');
  console.log('  ───────');
  for (const d of doctors) {
    console.log(`  ${d.email.padEnd(32)} ${d.name}  (${d.spec})`);
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  process.exit(0);
}

seed().catch((e) => { console.error('Seed failed:', e); process.exit(1); });
