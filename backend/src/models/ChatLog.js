const mongoose = require('mongoose');

const chatLogSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      index: true,
    },
    participants: [
      {
        socketId: String,
        ip: String,
        interests: [String],
      },
    ],
    messageCount: {
      type: Number,
      default: 0,
    },
    duration: {
      type: Number, // seconds
      default: 0,
    },
    endReason: {
      type: String,
      enum: ['disconnect', 'next', 'report', 'timeout'],
      default: 'disconnect',
    },
    flagged: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Auto delete chat logs after 7 days (privacy)
chatLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 604800 });

const ChatLog = mongoose.model('ChatLog', chatLogSchema);

module.exports = ChatLog;
