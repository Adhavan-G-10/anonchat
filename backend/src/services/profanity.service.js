const Filter = require('bad-words');
const xss = require('xss');

class ProfanityService {
  constructor() {
    this.filter = new Filter();
    
    // Add custom bad words
    this.filter.addWords('badword1', 'badword2');
  }

  /**
   * Check if message contains profanity
   */
  isProfane(text) {
    try {
      return this.filter.isProfane(text);
    } catch {
      return false;
    }
  }

  /**
   * Clean profanity from message
   */
  clean(text) {
    try {
      return this.filter.clean(text);
    } catch {
      return text;
    }
  }

  /**
   * Sanitize input - strip XSS and trim
   */
  sanitize(text) {
    if (typeof text !== 'string') return '';
    return xss(text.trim(), {
      whiteList: {}, // No HTML tags allowed
      stripIgnoreTag: true,
      stripIgnoreTagBody: ['script'],
    });
  }

  /**
   * Full process: sanitize + optionally clean profanity
   */
  process(text, cleanProfanity = true) {
    const sanitized = this.sanitize(text);
    if (cleanProfanity) {
      return this.clean(sanitized);
    }
    return sanitized;
  }

  /**
   * Validate message constraints
   */
  validate(text) {
    if (!text || typeof text !== 'string') {
      return { valid: false, error: 'Message must be a string' };
    }
    if (text.trim().length === 0) {
      return { valid: false, error: 'Message cannot be empty' };
    }
    if (text.length > 2000) {
      return { valid: false, error: 'Message too long (max 2000 chars)' };
    }
    return { valid: true };
  }
}

module.exports = new ProfanityService();
