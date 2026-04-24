# AnonChat — Production-Ready Anonymous Chat

> Omegle-style random 1-on-1 anonymous chat built with MERN + Socket.io + Redis

---

## 🏗 Architecture Overview

```
Browser ──WebSocket──▶ Node.js (Socket.io)
                              │
                    ┌─────────┴──────────┐
                    │                    │
                  Redis              MongoDB
              (Queue/Sessions)      (Reports/Logs)
```

### Matchmaking Flow

```
User A joins        User B joins
    │                    │
    ▼                    ▼
join_queue ──────▶  Redis Queue
    │                    │
    └──── findMatch() ───┘
              │
         [Lock acquired]
              │
       createSession()
         /        \
   match_found  match_found
   → User A      → User B
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- MongoDB (local or Atlas)
- Redis (local or Upstash)

### 1. Clone & Install

```bash
# Install backend
cd backend && npm install

# Install frontend
cd ../frontend && npm install
```

### 2. Configure Environment

```bash
# Backend
cp backend/.env.example backend/.env
# Edit with your MongoDB URI, Redis URL, etc.

# Frontend
cp frontend/.env.example frontend/.env
```

### 3. Run (Development)

```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd frontend && npm start
```

### 4. Run with Docker

```bash
docker-compose up
```
Visit: http://localhost:3000

---

## 📡 Socket Events Documentation

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join_queue` | `{ interests: string[] }` | Join matchmaking queue |
| `send_message` | `{ text: string }` | Send message to partner |
| `typing` | — | Notify partner user is typing |
| `stop_typing` | — | Notify partner user stopped typing |
| `next_user` | `{ interests: string[] }` | Skip partner, find new match |
| `report_user` | `{ reason, description }` | Report current partner |
| `webrtc_call_request` | — | Request voice call |
| `webrtc_call_accept` | — | Accept incoming call |
| `webrtc_call_reject` | — | Reject incoming call |
| `webrtc_call_end` | — | End active call |
| `webrtc_offer` | RTCSessionDescription | WebRTC offer |
| `webrtc_answer` | RTCSessionDescription | WebRTC answer |
| `webrtc_ice_candidate` | RTCIceCandidate | ICE candidate |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `match_found` | `{ sessionId, message }` | Paired with a partner |
| `receive_message` | `{ id, text, timestamp, fromSelf }` | Incoming message |
| `partner_typing` | — | Partner started typing |
| `partner_stop_typing` | — | Partner stopped typing |
| `partner_disconnected` | `{ message }` | Partner disconnected |
| `partner_left` | `{ message }` | Partner clicked Next |
| `queued` | `{ position }` | Added to waiting queue |
| `online_count` | `{ count }` | Current online user count |
| `error` | `{ message }` | Error occurred |

---

## 🔧 REST API

### POST /api/report
Submit a user report.

```json
{
  "reportedSocketId": "abc123",
  "reason": "harassment",
  "description": "Optional description",
  "chatSessionId": "session-uuid"
}
```

### GET /api/stats
Get server statistics (admin only).

**Headers:** `x-admin-secret: your-admin-secret`

```json
{
  "online": 142,
  "queued": 17,
  "reports": { "total": 45, "pending": 3 },
  "timestamp": "2024-01-01T12:00:00Z"
}
```

### GET /api/admin/reports
List reports (admin only).

**Headers:** `x-admin-secret: your-admin-secret`

Query: `?status=pending&page=1&limit=20`

### PATCH /api/admin/reports/:id
Update report status (admin only).

```json
{ "status": "actioned" }
```

### GET /api/health
Health check endpoint.

---

## 🌍 Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `5000` | Server port |
| `NODE_ENV` | No | `development` | Environment |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string |
| `REDIS_URL` | **Yes** | — | Redis connection URL |
| `ALLOWED_ORIGINS` | **Yes** | — | Comma-separated allowed CORS origins |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate limit window (ms) |
| `RATE_LIMIT_MAX` | No | `100` | Max requests per window |
| `ADMIN_SECRET` | **Yes** | — | Secret for admin endpoints |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `REACT_APP_SOCKET_URL` | **Yes** | — | Backend WebSocket URL |
| `REACT_APP_API_URL` | **Yes** | — | Backend REST API URL |
| `REACT_APP_STUN_SERVER` | No | Google STUN | STUN server URL |
| `REACT_APP_TURN_SERVER` | No | — | TURN server URL |
| `REACT_APP_TURN_USERNAME` | No | — | TURN username |
| `REACT_APP_TURN_CREDENTIAL` | No | — | TURN password |

---

## 🚢 Deployment Guide

### Backend → Render

1. Create new Web Service
2. Set build command: `npm install`
3. Set start command: `node src/server.js`
4. Add all env variables
5. Connect MongoDB Atlas + Upstash Redis

### Backend → Railway

```bash
railway init
railway add
railway up
```

### Frontend → Vercel

```bash
cd frontend
vercel --prod
```

Set `REACT_APP_SOCKET_URL` to your deployed backend URL.

### Using PM2 (VPS/EC2)

```bash
# Install PM2 globally
npm install -g pm2

# Start from project root
pm2 start ecosystem.config.js

# Monitor
pm2 monit

# Logs
pm2 logs anonchat
```

### Horizontal Scaling Notes

For multi-instance deployment, use **Redis Adapter** for Socket.io:

```bash
npm install @socket.io/redis-adapter
```

```js
// In server.js
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient } = require('redis');

const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();
await Promise.all([pubClient.connect(), subClient.connect()]);
io.adapter(createAdapter(pubClient, subClient));
```

Use a **sticky sessions** load balancer (e.g., AWS ALB, Nginx `ip_hash`) so each user's WebSocket always routes to the same server instance.

---

## 🧪 Stress Testing

```bash
# 50 concurrent users
node backend/src/tests/stress.test.js 50 http://localhost:5000

# 200 concurrent users against production
node backend/src/tests/stress.test.js 200 https://your-backend.com
```

---

## 📁 Project Structure

```
anonchat/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js      # MongoDB connection
│   │   │   └── redis.js         # Redis client + key schema
│   │   ├── controllers/
│   │   │   └── report.controller.js
│   │   ├── models/
│   │   │   ├── Report.js
│   │   │   └── ChatLog.js
│   │   ├── routes/
│   │   │   └── index.js
│   │   ├── services/
│   │   │   ├── matchmaking.service.js  ← Core engine
│   │   │   └── profanity.service.js
│   │   ├── socket/
│   │   │   └── index.js         ← All socket event handlers
│   │   ├── utils/
│   │   │   └── logger.js
│   │   ├── tests/
│   │   │   └── stress.test.js
│   │   ├── app.js               # Express app
│   │   └── server.js            # Entry point
│   ├── Dockerfile
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ChatWindow.jsx
│   │   │   ├── Landing.jsx
│   │   │   ├── ReportModal.jsx
│   │   │   └── VoiceCall.jsx
│   │   ├── context/
│   │   │   └── ChatContext.jsx  ← Global state + socket events
│   │   ├── services/
│   │   │   ├── socket.service.js
│   │   │   └── webrtc.service.js
│   │   ├── styles/
│   │   │   └── main.css
│   │   ├── App.js
│   │   └── index.js
│   ├── public/
│   │   └── index.html
│   ├── Dockerfile
│   └── package.json
│
├── docker-compose.yml
├── ecosystem.config.js          # PM2 config
└── README.md
```

---

## 🔐 Security Checklist

- [x] Helmet.js — HTTP security headers
- [x] CORS — strict origin allowlist
- [x] Rate limiting — IP-based (express-rate-limit)
- [x] Input sanitization — XSS protection (xss package)
- [x] MongoDB sanitization — NoSQL injection prevention
- [x] Profanity filter — bad-words package
- [x] Max connections per IP — WebSocket abuse prevention
- [x] Message length limits — 2000 chars max
- [x] Request body size limit — 10kb
- [x] Distributed locking — race condition prevention
- [x] Data privacy — chat logs TTL 7 days, reports TTL 30 days
- [x] Admin endpoints — secret key protected
- [x] No PII stored — anonymous by design

---

## 📝 License

MIT
