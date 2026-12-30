const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
require('dotenv').config();

const db = require('./config/database');
const authRoutes = require('./routes/auth');
const appointmentsRoutes = require('./routes/appointments');
const doctorsRoutes = require('./routes/doctors');
const diagnosisRoute = require('./routes/diagnosis');
const healthRecordsRoutes = require('./routes/health-records');
const abhaRoutes = require('./routes/abha');

const app = express();
const PORT = process.env.PORT || 5001;

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow serving uploaded files
}));

// CORS configuration
// In development, allow any localhost port (Vite may pick 5173, 5174, etc.)
// In production, restrict to FRONTEND_URL exactly.
const allowedOrigin = (origin, callback) => {
  if (!origin) return callback(null, true); // non-browser requests (curl, mobile)
  if (process.env.NODE_ENV !== 'production') {
    if (/^http:\/\/localhost:\d+$/.test(origin)) return callback(null, true);
  }
  const allowed = process.env.FRONTEND_URL || 'http://localhost:5173';
  if (origin === allowed) return callback(null, true);
  const err = new Error(`CORS: origin ${origin} not allowed`);
  err.status = 403;
  callback(err);
};

app.use(cors({
  origin: allowedOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again later.' }
});
app.use(limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check — uses SQLite get (not pool.query)
app.get('/health', async (req, res) => {
  try {
    await db.get('SELECT 1');
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected'
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: error.message
    });
  }
});

// Serve uploaded files (health record attachments)
app.use('/uploads', express.static(path.join(__dirname, '../../uploads')));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/appointments', appointmentsRoutes);
app.use('/api/doctors', doctorsRoutes);
app.use('/api', diagnosisRoute);
app.use('/api/health-records', healthRecordsRoutes);
app.use('/api/abha', abhaRoutes);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  if (error.status === 403) {
    return res.status(403).json({ error: error.message || 'Forbidden' });
  }
  if (error.name === 'MulterError') {
    return res.status(400).json({ error: error.message || 'File upload error' });
  }
  if (error.message && error.message.includes('is not allowed')) {
    return res.status(400).json({ error: error.message });
  }
  res.status(500).json({
    error: 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { details: error.message })
  });
});

// Catch anything that escapes route try/catches — log it but keep the process alive
// EADDRINUSE means the server never bound — let it crash so nodemon can report it clearly
process.on('uncaughtException', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Run: lsof -ti :${PORT} | xargs kill -9`);
    process.exit(1);
  }
  console.error('Uncaught exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

// Graceful shutdown — SQLite has no pool.end(), just exit
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});
process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Only start server if not in test mode (tests import app without starting)
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`🔐 Auth API: http://localhost:${PORT}/api/auth`);
    console.log(`📅 Appointments API: http://localhost:${PORT}/api/appointments`);
    console.log(`👨‍⚕️ Doctors API: http://localhost:${PORT}/api/doctors`);
    console.log(`📋 Health Records API: http://localhost:${PORT}/api/health-records`);
    console.log(`🏥 ABHA API: http://localhost:${PORT}/api/abha`);
  });
}

module.exports = app;
