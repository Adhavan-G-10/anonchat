const { v4: uuidv4 } = require('uuid');
const matchmaking = require('../services/matchmaking.service');
const profanity = require('../services/profanity.service');
const ChatLog = require('../models/ChatLog');
const logger = require('../utils/logger');

// Socket event constants
const EVENTS = {
  // Client → Server
  JOIN_QUEUE: 'join_queue',
  SEND_MESSAGE: 'send_message',
  TYPING: 'typing',
  STOP_TYPING: 'stop_typing',
  NEXT_USER: 'next_user',
  REPORT_USER: 'report_user',
  // WebRTC signaling
  WEBRTC_OFFER: 'webrtc_offer',
  WEBRTC_ANSWER: 'webrtc_answer',
  WEBRTC_ICE: 'webrtc_ice_candidate',
  WEBRTC_CALL_REQUEST: 'webrtc_call_request',
  WEBRTC_CALL_ACCEPT: 'webrtc_call_accept',
  WEBRTC_CALL_REJECT: 'webrtc_call_reject',
  WEBRTC_CALL_END: 'webrtc_call_end',

  // Server → Client
  MATCH_FOUND: 'match_found',
  RECEIVE_MESSAGE: 'receive_message',
  PARTNER_TYPING: 'partner_typing',
  PARTNER_STOP_TYPING: 'partner_stop_typing',
  PARTNER_DISCONNECTED: 'partner_disconnected',
  PARTNER_LEFT: 'partner_left',
  QUEUED: 'queued',
  ERROR: 'error',
  ONLINE_COUNT: 'online_count',
  QUEUE_POSITION: 'queue_position',
};

// Track IP → socket mappings for abuse detection
const ipSocketMap = new Map();

const registerSocketHandlers = (io, socket) => {
  const ip = socket.handshake.headers['x-forwarded-for']?.split(',')[0] || 
             socket.handshake.address;

  // Track multiple tabs from same IP
  if (!ipSocketMap.has(ip)) ipSocketMap.set(ip, new Set());
  ipSocketMap.get(ip).add(socket.id);

  // Limit connections per IP (anti-abuse)
  if (ipSocketMap.get(ip).size > 5) {
    logger.warn(`IP ${ip} exceeded connection limit`);
    socket.emit(EVENTS.ERROR, { message: 'Too many connections from your IP' });
    socket.disconnect(true);
    return;
  }

  logger.info(`Socket connected: ${socket.id} from ${ip}`);

  // ─────────────────────────────────────────────────────────────
  // JOIN QUEUE
  // ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.JOIN_QUEUE, async (data = {}) => {
    try {
      const interests = Array.isArray(data.interests) 
        ? data.interests.slice(0, 5).map(i => profanity.sanitize(String(i)).slice(0, 30))
        : [];

      // Store user data
      await matchmaking.setUserData(socket.id, {
        socketId: socket.id,
        ip,
        interests,
        joinedAt: Date.now(),
      });

      await matchmaking.incrementOnline();

      // Broadcast updated online count
      const onlineCount = await matchmaking.getOnlineCount();
      io.emit(EVENTS.ONLINE_COUNT, { count: onlineCount });

      // Try to find a match
      const partnerId = await matchmaking.findMatch(socket.id, interests);

      if (partnerId) {
        // Match found!
        await _establishMatch(io, socket.id, partnerId, interests);
      } else {
        // Add to waiting queue
        for (const interest of interests) {
          await matchmaking.joinInterestQueue(socket.id, interest);
        }
        await matchmaking.joinQueue(socket.id);

        socket.emit(EVENTS.QUEUED, { position: await matchmaking.getQueueLength() });
        logger.debug(`Socket ${socket.id} added to queue`);
      }
    } catch (err) {
      logger.error('JOIN_QUEUE error:', err);
      socket.emit(EVENTS.ERROR, { message: 'Failed to join queue' });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // SEND MESSAGE
  // ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.SEND_MESSAGE, async (data = {}) => {
    try {
      const { text } = data;
      const validation = profanity.validate(text);
      if (!validation.valid) {
        socket.emit(EVENTS.ERROR, { message: validation.error });
        return;
      }

      const session = await matchmaking.getSession(socket.id);
      if (!session) {
        socket.emit(EVENTS.ERROR, { message: 'No active chat session' });
        return;
      }

      const cleanText = profanity.process(text);
      const message = {
        id: uuidv4(),
        text: cleanText,
        timestamp: Date.now(),
        fromSelf: false,
      };

      // Send to partner
      io.to(session.partnerId).emit(EVENTS.RECEIVE_MESSAGE, message);

      // Confirm to sender
      socket.emit(EVENTS.RECEIVE_MESSAGE, { ...message, fromSelf: true });
    } catch (err) {
      logger.error('SEND_MESSAGE error:', err);
      socket.emit(EVENTS.ERROR, { message: 'Failed to send message' });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // TYPING INDICATORS
  // ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.TYPING, async () => {
    const session = await matchmaking.getSession(socket.id);
    if (session) {
      io.to(session.partnerId).emit(EVENTS.PARTNER_TYPING);
    }
  });

  socket.on(EVENTS.STOP_TYPING, async () => {
    const session = await matchmaking.getSession(socket.id);
    if (session) {
      io.to(session.partnerId).emit(EVENTS.PARTNER_STOP_TYPING);
    }
  });

  // ─────────────────────────────────────────────────────────────
  // NEXT USER (skip partner)
  // ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.NEXT_USER, async (data = {}) => {
    try {
      const session = await matchmaking.getSession(socket.id);

      if (session) {
        // Log session end
        _logSessionEnd(session, 'next').catch(() => {});

        // Notify partner they were skipped
        io.to(session.partnerId).emit(EVENTS.PARTNER_LEFT, {
          message: 'Your partner has left. Looking for a new match...',
        });

        // Delete current session
        await matchmaking.deleteSession(socket.id);

        // Re-queue the partner
        const partnerData = await matchmaking.getUserData(session.partnerId);
        if (partnerData) {
          await _requeueUser(io, session.partnerId, partnerData.interests || []);
        }
      }

      // Find new match for current user
      const interests = data.interests || [];
      const newPartnerId = await matchmaking.findMatch(socket.id, interests);

      if (newPartnerId) {
        await _establishMatch(io, socket.id, newPartnerId, interests);
      } else {
        await matchmaking.joinQueue(socket.id);
        socket.emit(EVENTS.QUEUED, { position: await matchmaking.getQueueLength() });
      }
    } catch (err) {
      logger.error('NEXT_USER error:', err);
      socket.emit(EVENTS.ERROR, { message: 'Failed to find next user' });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // REPORT USER
  // ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.REPORT_USER, async (data = {}) => {
    try {
      const session = await matchmaking.getSession(socket.id);
      const { reason = 'other', description = '' } = data;

      const Report = require('../models/Report');
      await Report.create({
        reporterSocketId: socket.id,
        reportedSocketId: session?.partnerId || data.reportedId || 'unknown',
        reporterIp: ip,
        reason,
        description: profanity.sanitize(description).slice(0, 500),
        chatSessionId: session?.sessionId,
      });

      socket.emit('report_submitted', { success: true });
      logger.info(`Report filed by ${socket.id} against ${session?.partnerId}`);
    } catch (err) {
      logger.error('REPORT_USER error:', err);
      socket.emit(EVENTS.ERROR, { message: 'Failed to submit report' });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // WEBRTC SIGNALING
  // ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.WEBRTC_CALL_REQUEST, async () => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_CALL_REQUEST);
  });

  socket.on(EVENTS.WEBRTC_CALL_ACCEPT, async () => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_CALL_ACCEPT);
  });

  socket.on(EVENTS.WEBRTC_CALL_REJECT, async () => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_CALL_REJECT);
  });

  socket.on(EVENTS.WEBRTC_CALL_END, async () => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_CALL_END);
  });

  socket.on(EVENTS.WEBRTC_OFFER, async (offer) => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_OFFER, offer);
  });

  socket.on(EVENTS.WEBRTC_ANSWER, async (answer) => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_ANSWER, answer);
  });

  socket.on(EVENTS.WEBRTC_ICE, async (candidate) => {
    const session = await matchmaking.getSession(socket.id);
    if (session) io.to(session.partnerId).emit(EVENTS.WEBRTC_ICE, candidate);
  });

  // ─────────────────────────────────────────────────────────────
  // DISCONNECT
  // ─────────────────────────────────────────────────────────────
  socket.on('disconnect', async (reason) => {
    logger.info(`Socket disconnected: ${socket.id}, reason: ${reason}`);

    // Clean up IP tracking
    if (ipSocketMap.has(ip)) {
      ipSocketMap.get(ip).delete(socket.id);
      if (ipSocketMap.get(ip).size === 0) ipSocketMap.delete(ip);
    }

    try {
      // Notify and requeue partner
      const session = await matchmaking.getSession(socket.id);
      if (session) {
        _logSessionEnd(session, 'disconnect').catch(() => {});

        io.to(session.partnerId).emit(EVENTS.PARTNER_DISCONNECTED, {
          message: 'Your partner disconnected. Looking for a new match...',
        });

        await matchmaking.deleteSession(socket.id);

        // Requeue partner
        const partnerData = await matchmaking.getUserData(session.partnerId);
        if (partnerData) {
          await _requeueUser(io, session.partnerId, partnerData.interests || []);
        }
      }

      // Full cleanup
      await matchmaking.cleanupUser(socket.id);

      // Update online count
      const onlineCount = await matchmaking.getOnlineCount();
      io.emit(EVENTS.ONLINE_COUNT, { count: onlineCount });
    } catch (err) {
      logger.error('DISCONNECT cleanup error:', err);
    }
  });
};

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

async function _establishMatch(io, socketId, partnerId, interests = []) {
  const session = await matchmaking.createSession(socketId, partnerId);

  const matchPayload = {
    sessionId: session.sessionId,
    message: 'Match found! Say hello 👋',
    timestamp: Date.now(),
  };

  io.to(socketId).emit('match_found', matchPayload);
  io.to(partnerId).emit('match_found', matchPayload);

  logger.info(`Match established: ${socketId} ↔ ${partnerId} [session: ${session.sessionId}]`);
}

async function _requeueUser(io, socketId, interests = []) {
  const newPartnerId = await matchmaking.findMatch(socketId, interests);

  if (newPartnerId) {
    await _establishMatch(io, socketId, newPartnerId, interests);
  } else {
    for (const interest of interests) {
      await matchmaking.joinInterestQueue(socketId, interest);
    }
    await matchmaking.joinQueue(socketId);
    io.to(socketId).emit('queued', { position: await matchmaking.getQueueLength() });
  }
}

async function _logSessionEnd(session, reason) {
  try {
    if (!session?.sessionId) return;
    await ChatLog.create({
      sessionId: session.sessionId,
      participants: session.participants?.map((id) => ({ socketId: id })) || [],
      endReason: reason,
      duration: Math.floor((Date.now() - (session.startedAt || Date.now())) / 1000),
    });
  } catch (err) {
    // Non-critical
  }
}

module.exports = { registerSocketHandlers, EVENTS };
