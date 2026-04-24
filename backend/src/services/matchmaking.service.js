const { getRedisClient, KEYS, TTL } = require('../config/redis');
const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');

class MatchmakingService {
  constructor() {
    this.redis = getRedisClient();
    this.lockPrefix = 'anonchat:lock:';
    this.lockTTL = 5000; // 5 seconds
  }

  /**
   * Acquire distributed lock to prevent race conditions
   */
  async acquireLock(key, ttl = this.lockTTL) {
    const lockKey = `${this.lockPrefix}${key}`;
    const lockValue = uuidv4();
    const result = await this.redis.set(lockKey, lockValue, 'PX', ttl, 'NX');
    if (result === 'OK') return lockValue;
    return null;
  }

  async releaseLock(key, lockValue) {
    const lockKey = `${this.lockPrefix}${key}`;
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    return this.redis.eval(script, 1, lockKey, lockValue);
  }

  /**
   * Store user data in Redis
   */
  async setUserData(socketId, data) {
    await this.redis.setex(
      KEYS.USER_DATA(socketId),
      TTL.USER_DATA,
      JSON.stringify(data)
    );
  }

  async getUserData(socketId) {
    const data = await this.redis.get(KEYS.USER_DATA(socketId));
    return data ? JSON.parse(data) : null;
  }

  async deleteUserData(socketId) {
    await this.redis.del(KEYS.USER_DATA(socketId));
  }

  /**
   * Create or retrieve a session between two sockets
   */
  async createSession(socket1Id, socket2Id) {
    const sessionId = uuidv4();
    const sessionData = {
      sessionId,
      startedAt: Date.now(),
      participants: [socket1Id, socket2Id],
    };

    await Promise.all([
      this.redis.setex(
        KEYS.SESSION(socket1Id),
        TTL.SESSION,
        JSON.stringify({ partnerId: socket2Id, sessionId })
      ),
      this.redis.setex(
        KEYS.SESSION(socket2Id),
        TTL.SESSION,
        JSON.stringify({ partnerId: socket1Id, sessionId })
      ),
    ]);

    return sessionData;
  }

  async getSession(socketId) {
    const data = await this.redis.get(KEYS.SESSION(socketId));
    return data ? JSON.parse(data) : null;
  }

  async deleteSession(socketId) {
    const session = await this.getSession(socketId);
    if (session) {
      await Promise.all([
        this.redis.del(KEYS.SESSION(socketId)),
        this.redis.del(KEYS.SESSION(session.partnerId)),
      ]);
    }
    return session;
  }

  /**
   * Add user to the general waiting queue
   */
  async joinQueue(socketId) {
    // Check if already in queue
    const rank = await this.redis.lpos(KEYS.WAITING_QUEUE, socketId);
    if (rank !== null) {
      logger.debug(`Socket ${socketId} already in queue at position ${rank}`);
      return false;
    }
    await this.redis.rpush(KEYS.WAITING_QUEUE, socketId);
    return true;
  }

  /**
   * Add user to interest-specific queue
   */
  async joinInterestQueue(socketId, interest) {
    const queueKey = KEYS.INTEREST_QUEUE(interest.toLowerCase().trim());
    const rank = await this.redis.lpos(queueKey, socketId);
    if (rank !== null) return false;
    await this.redis.rpush(queueKey, socketId);
    return true;
  }

  /**
   * Remove user from all queues
   */
  async leaveQueue(socketId) {
    await this.redis.lrem(KEYS.WAITING_QUEUE, 0, socketId);
  }

  async leaveInterestQueue(socketId, interest) {
    const queueKey = KEYS.INTEREST_QUEUE(interest.toLowerCase().trim());
    await this.redis.lrem(queueKey, 0, socketId);
  }

  /**
   * Match user with a partner - returns partnerId or null
   * Uses atomic lock to prevent race conditions
   */
  async findMatch(socketId, interests = []) {
    const lockKey = `match:${socketId}`;
    const lock = await this.acquireLock(lockKey);
    if (!lock) {
      logger.debug(`Could not acquire lock for ${socketId}`);
      return null;
    }

    try {
      // 1. Try interest-based matching first
      if (interests.length > 0) {
        for (const interest of interests) {
          const match = await this._tryMatchFromQueue(
            socketId,
            KEYS.INTEREST_QUEUE(interest.toLowerCase().trim())
          );
          if (match) return match;
        }
      }

      // 2. Fall back to general queue
      return await this._tryMatchFromQueue(socketId, KEYS.WAITING_QUEUE);
    } finally {
      await this.releaseLock(lockKey, lock);
    }
  }

  async _tryMatchFromQueue(socketId, queueKey) {
    // Pop from front of queue
    const partnerId = await this.redis.lpop(queueKey);
    
    if (!partnerId) return null;
    
    // Don't match with yourself
    if (partnerId === socketId) {
      // Put back and return null
      await this.redis.lpush(queueKey, partnerId);
      return null;
    }

    // Verify partner still has user data (is still connected)
    const partnerData = await this.getUserData(partnerId);
    if (!partnerData) {
      // Partner gone, try again
      logger.debug(`Partner ${partnerId} no longer available, skipping`);
      return await this._tryMatchFromQueue(socketId, queueKey);
    }

    return partnerId;
  }

  /**
   * Online count management
   */
  async incrementOnline() {
    return this.redis.incr(KEYS.ONLINE_COUNT);
  }

  async decrementOnline() {
    const count = await this.redis.decr(KEYS.ONLINE_COUNT);
    if (count < 0) await this.redis.set(KEYS.ONLINE_COUNT, 0);
    return Math.max(0, count);
  }

  async getOnlineCount() {
    const count = await this.redis.get(KEYS.ONLINE_COUNT);
    return parseInt(count || '0', 10);
  }

  async getQueueLength() {
    return this.redis.llen(KEYS.WAITING_QUEUE);
  }

  /**
   * Clean up all data for a disconnected user
   */
  async cleanupUser(socketId) {
    await Promise.all([
      this.leaveQueue(socketId),
      this.deleteUserData(socketId),
      this.decrementOnline(),
    ]);
  }
}

module.exports = new MatchmakingService();
