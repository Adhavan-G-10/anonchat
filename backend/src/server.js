require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const createApp = require('./app');
const connectDB = require('./config/database');
const { getRedisClient } = require('./config/redis');
const { registerSocketHandlers } = require('./socket');
const logger = require('./utils/logger');
const fs = require('fs');
const path = require('path');

// Ensure logs directory exists
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  // Connect to MongoDB
  await connectDB();

  // Initialize Redis
  getRedisClient();

  // Create Express app
  const app = createApp();

  // Create HTTP server
  const server = http.createServer(app);

  // ── Socket.IO ─────────────────────────────────────────────
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(',');
  
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ['websocket', 'polling'],
    // For horizontal scaling with Redis adapter:
    // adapter: createAdapter(pubClient, subClient),
  });

  // ── Socket Rate Limiting ───────────────────────────────────
  const socketConnections = new Map();

  io.use((socket, next) => {
    const ip = socket.handshake.headers['x-forwarded-for']?.split(',')[0] ||
               socket.handshake.address;
    
    const now = Date.now();
    const windowMs = 60 * 1000;
    const maxConnections = 10;

    if (!socketConnections.has(ip)) {
      socketConnections.set(ip, []);
    }

    const connections = socketConnections.get(ip).filter(t => now - t < windowMs);
    connections.push(now);
    socketConnections.set(ip, connections);

    if (connections.length > maxConnections) {
      logger.warn(`Socket rate limit hit for IP: ${ip}`);
      return next(new Error('Rate limit exceeded'));
    }

    next();
  });

  // Register handlers per socket
  io.on('connection', (socket) => {
    registerSocketHandlers(io, socket);
  });

  // ── Start Server ──────────────────────────────────────────
  server.listen(PORT, () => {
    logger.info(`🚀 AnonChat server running on port ${PORT}`);
    logger.info(`📡 WebSocket ready`);
    logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  });

  // ── Graceful Shutdown ─────────────────────────────────────
  const shutdown = async (signal) => {
    logger.info(`${signal} received. Shutting down gracefully...`);
    server.close(() => {
      logger.info('HTTP server closed');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception:', err);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled Rejection:', reason);
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
