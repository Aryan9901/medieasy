# Complete Setup Instructions

## Overview

This project uses a custom Node.js backend for full control over authentication and database operations. Follow these steps to get everything running.

## Prerequisites

- Node.js (v16 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

## Backend Setup

### 1. Install PostgreSQL

**Windows:**

- Download from https://www.postgresql.org/download/windows/
- Install and remember your password

**macOS:**

```bash
brew install postgresql
brew services start postgresql
```

**Linux (Ubuntu):**

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

### 2. Create Database

```sql
-- Connect to PostgreSQL as superuser
psql -U postgres

-- Create database
CREATE DATABASE rural_healthcare;

-- Create user (optional)
CREATE USER healthcare_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE rural_healthcare TO healthcare_user;

-- Exit
\q
```

### 3. Setup Backend

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env
```

### 4. Configure Environment

Edit `backend/.env`:

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=rural_healthcare
DB_USER=postgres
DB_PASSWORD=your_postgres_password

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=7d

# CORS Configuration
FRONTEND_URL=http://localhost:5173
```

### 5. Run Database Migrations

```bash
# From backend directory
npm run migrate
```

### 6. Start Backend Server

```bash
# Development mode (with auto-reload)
npm run dev

# Or production mode
npm start
```

The backend will be running on `http://localhost:5000`

## Frontend Setup

### 1. Install Dependencies

```bash
# From project root
npm install
```

### 2. Update Environment Variables

The `.env` file has been updated to use the new backend:

```env
# Backend API Configuration
VITE_API_URL=http://localhost:5000/api

# Google AI Configuration
VITE_GOOGLE_AI_API_KEY=AIzaSyCiOAeaaZKWkhIE8Mng8eo1qY-ksHXs-_o
```

### 3. Start Frontend

```bash
npm run dev
```

The frontend will be running on `http://localhost:5173`

## Testing the Setup

### 1. Health Check

Visit `http://localhost:5000/health` - you should see:

```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "database": "connected"
}
```

### 2. Test Registration

1. Go to `http://localhost:5173`
2. Click "Sign Up"
3. Fill out the form
4. Submit - you should be logged in successfully

### 3. Test Login

1. Sign out
2. Click "Sign In"
3. Use your credentials
4. Should log in successfully

## API Endpoints

The backend provides these endpoints:

- `POST /api/auth/signup` - Register new user
- `POST /api/auth/signin` - Login user
- `POST /api/auth/signout` - Logout user
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update profile
- `GET /health` - Health check

## Database Schema

The database includes these tables:

- `users` - User accounts and profiles
- `doctors` - Doctor-specific information
- `consultations` - Medical consultations
- `health_records` - Patient health records
- `messages` - Chat messages
- `notifications` - User notifications
- `user_sessions` - JWT session management

## Troubleshooting

### Backend Issues

**Database connection failed:**

1. Check PostgreSQL is running
2. Verify credentials in `.env`
3. Ensure database exists

**Port already in use:**

```bash
# Kill process on port 5000
npx kill-port 5000
```

**Migration failed:**

1. Check database connection
2. Ensure user has proper permissions
3. Check for syntax errors in schema.sql

### Frontend Issues

**API connection failed:**

1. Ensure backend is running on port 5000
2. Check VITE_API_URL in .env
3. Check browser console for CORS errors

**Authentication not working:**

1. Clear localStorage
2. Check JWT_SECRET is set in backend
3. Verify token is being sent in requests

### Common Solutions

**Clear everything and restart:**

```bash
# Stop all servers
# Clear browser localStorage
# Restart backend
cd backend && npm run dev

# Restart frontend (in new terminal)
npm run dev
```

**Reset database:**

```bash
# Drop and recreate database
psql -U postgres -c "DROP DATABASE rural_healthcare;"
psql -U postgres -c "CREATE DATABASE rural_healthcare;"

# Run migrations again
cd backend && npm run migrate
```

## Production Deployment

For production deployment:

1. Set `NODE_ENV=production`
2. Use strong JWT_SECRET
3. Configure proper database (not localhost)
4. Set up SSL certificates
5. Use process manager (PM2)
6. Configure reverse proxy (nginx)
7. Set up monitoring and logging

## Support

If you encounter issues:

1. Check the console logs (both frontend and backend)
2. Verify all environment variables are set
3. Ensure all services are running
4. Check database connectivity
5. Clear browser cache and localStorage

The custom backend provides full control over authentication and database operations with a clean, maintainable architecture.
