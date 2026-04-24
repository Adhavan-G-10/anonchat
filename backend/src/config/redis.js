const Redis = require('ioredis');
const logger = require('../utils/logger');

let redisClient = null;

const createRedisClient = () => {
  const config = {
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      logger.warn(`Redis retry attempt ${times}, delay: ${delay}ms`);
      return delay;
    },
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  };

  if (process.env.REDIS_URL) {
    redisClient = new Redis(process.env.REDIS_URL, config);
  } else {
    redisClient = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: process.env.REDIS_PORT || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      ...config,
    });
  }

  redisClient.on('connect', () => logger.info('Redis connected'));
  redisClient.on('error', (err) => logger.error('Redis error:', err));
  redisClient.on('close', () => logger.warn('Redis connection closed'));

  return redisClient;
};

const getRedisClient = () => {
  if (!redisClient) {
    return createRedisClient();
  }
  return redisClient;
};

// Keys
const KEYS = {
  WAITING_QUEUE: 'anonchat:queue:waiting',
  INTEREST_QUEUE: (interest) => `anonchat:queue:interest:${interest}`,
  SESSION: (socketId) => `anonchat:session:${socketId}`,
  USER_DATA: (socketId) => `anonchat:user:${socketId}`,
  ONLINE_COUNT: 'anonchat:stats:online',
  RATE_LIMIT: (ip) => `anonchat:ratelimit:${ip}`,
};

// TTL in seconds
const TTL = {
  SESSION: 3600,       // 1 hour
  USER_DATA: 3600,
  RATE_LIMIT: 60,
};

module.exports = { getRedisClient, createRedisClient, KEYS, TTL };
