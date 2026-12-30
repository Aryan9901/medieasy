# API Reference

Base URL: `http://localhost:5001` (development) | `https://your-domain.com` (production)

All authenticated endpoints require the header:
```
Authorization: Bearer <jwt_token>
```

---

## Health Check

### `GET /health`
Returns server and database status. No auth required.

**Response `200`**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T10:00:00.000Z",
  "database": "connected"
}
```

---

## Authentication — `/api/auth`

### `POST /api/auth/signup`
Register a new user.

**Request body**
```json
{
  "email": "user@example.com",
  "password": "securepassword",
  "name": "Arjun Singh",
  "phone": "+919876543210",
  "age": 28,
  "gender": "male",
  "language": "hi",
  "location": "Rajasthan",
  "role": "customer"
}
```
`role` accepts `"customer"` (default), `"doctor"`, or `"manager"`.

**Response `201`**
```json
{
  "message": "User created successfully",
  "token": "<jwt>",
  "user": { "id": "...", "name": "Arjun Singh", "role": "customer", ... }
}
```

---

### `POST /api/auth/signin`
Authenticate and receive a JWT.

**Request body**
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```

**Response `200`**
```json
{
  "token": "<jwt>",
  "user": { "id": "...", "name": "Arjun Singh", "role": "customer", ... }
}
```

---

### `POST /api/auth/signout`
Invalidate the current session. 🔒 Auth required.

**Response `200`**
```json
{ "message": "Signed out successfully" }
```

---

### `GET /api/auth/me`
Get the authenticated user's profile. 🔒 Auth required.

**Response `200`**
```json
{
  "user": { "id": "...", "email": "...", "name": "...", "role": "customer", ... }
}
```

---

### `PUT /api/auth/profile`
Update the authenticated user's profile fields. 🔒 Auth required.

**Request body** — any subset of updatable fields:
```json
{
  "name": "Arjun Kumar Singh",
  "phone": "+919000000000",
  "location": "Jaipur"
}
```

**Response `200`**
```json
{
  "message": "Profile updated successfully",
  "user": { ... }
}
```

---

### `POST /api/auth/change-password`
Change the authenticated user's password. Auth required.

**Request body**
```json
{
  "currentPassword": "oldpassword",
  "newPassword": "newpassword123"
}
```

**Response `200`**
```json
{ "message": "Password updated successfully" }
```

---

## Doctors — `/api/doctors`

### `GET /api/doctors`
List all doctors. No auth required.

**Query parameters**

| Param | Type | Description |
|---|---|---|
| `available` | `true` \| `false` | Filter by availability |
| `specialization` | string | Partial match on specialization |

**Response `200`**
```json
{
  "data": [
    {
      "id": "...",
      "name": "Dr. Priya Sharma",
      "specialization": "General Medicine",
      "experience": "5 years",
      "languages": ["Hindi", "English"],
      "available": true,
      "rating": 4.7,
      "consultation_fee": 300,
      "verified": true
    }
  ]
}
```

---

### `GET /api/doctors/:id`
Get a single doctor's full profile. No auth required.

**Response `200`**
```json
{
  "data": {
    "id": "...",
    "name": "Dr. Priya Sharma",
    "bio": "...",
    "education": ["MBBS - AIIMS Delhi"],
    "certifications": ["MD General Medicine"],
    "working_hours": {
      "start": "09:00",
      "end": "17:00",
      "days": ["monday", "tuesday", "wednesday", "thursday", "friday"]
    }
  }
}
```

---

### `POST /api/doctors`
Add a new doctor. 🔒 Manager only.

**Request body**
```json
{
  "name": "Dr. Rahul Verma",
  "specialization": "Cardiology",
  "experience": 8,
  "languages": ["Hindi", "English"],
  "consultation_fee": 500
}
```

**Response `201`**
```json
{
  "message": "Doctor added successfully",
  "data": { ... }
}
```

---

### `PATCH /api/doctors/:id`
Update doctor availability or rating. 🔒 Auth required.

**Request body**
```json
{
  "available": false,
  "rating": 4.5
}
```

---

### `DELETE /api/doctors/:id`
Remove a doctor. 🔒 Manager only.

**Response `200`**
```json
{ "message": "Doctor deleted successfully" }
```

---

## Appointments — `/api/appointments`

### `POST /api/appointments`
Book a new consultation. 🔒 Auth required.

**Request body**
```json
{
  "doctor_id": "<doctor-uuid>",
  "scheduled_at": "2024-02-15T10:30:00.000Z",
  "notes": "Persistent cough for 3 days",
  "symptoms": ["cough", "fever", "fatigue"]
}
```

**Response `201`**
```json
{
  "message": "Appointment scheduled successfully",
  "data": {
    "id": "...",
    "customer_name": "Arjun Singh",
    "doctor_name": "Dr. Priya Sharma",
    "scheduled_at": "2024-02-15T10:30:00.000Z",
    "meeting_link": "https://meet.jit.si/ABCD1",
    "status": "scheduled"
  }
}
```

---

### `GET /api/appointments`
List appointments for the authenticated user. 🔒 Auth required.

Role behavior:
- **Customer** — only their own appointments.
- **Doctor** — only appointments assigned to them.
- **Manager** — all appointments.

**Response `200`**
```json
{
  "data": [ { ...appointment }, ... ]
}
```

---

### `GET /api/appointments/:id`
Get a single appointment. 🔒 Auth required. Must be a participant or manager.

---

### `PATCH /api/appointments/:id`
Update appointment status or notes. 🔒 Auth required.

**Request body**
```json
{
  "status": "completed",
  "notes": "Prescribed antibiotics for 5 days"
}
```

`status` accepts: `scheduled` | `ongoing` | `completed` | `cancelled`

---

### `DELETE /api/appointments/:id`
Cancel an appointment. 🔒 Auth required. Must be the booking patient or a manager.

---

## AI Diagnosis — `/api`

### `POST /api/getDiagnosis`
Run AI symptom analysis via Hugging Face Inference API.

**Request body**
```json
{
  "age": 32,
  "gender": "female",
  "symptoms": "headache, nausea, blurred vision"
}
```

**Response `200`**
```json
{
  "diagnosis": {
    "severity": "medium",
    "possibleConditions": ["Migraine", "Hypertension"],
    "recommendations": [
      "Rest in a dark, quiet room",
      "Stay hydrated",
      "Consult a doctor if symptoms worsen"
    ],
    "urgency": "See a doctor within 24 hours",
    "shouldSeeDoctor": true
  }
}
```

---

## Error Responses

All errors follow this shape:

```json
{
  "error": "Human-readable error message",
  "details": "Only present in development mode"
}
```

| Status | Meaning |
|---|---|
| `400` | Bad request — missing or invalid fields |
| `401` | Unauthorized — missing or invalid JWT |
| `403` | Forbidden — insufficient role permissions |
| `404` | Resource not found |
| `429` | Rate limit exceeded (100 req / 15 min per IP) |
| `500` | Internal server error |
