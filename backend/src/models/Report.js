const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    reporterSocketId: {
      type: String,
      required: true,
      index: true,
    },
    reportedSocketId: {
      type: String,
      required: true,
      index: true,
    },
    reporterIp: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      enum: ['spam', 'harassment', 'inappropriate_content', 'hate_speech', 'other'],
      required: true,
    },
    description: {
      type: String,
      maxlength: 500,
      default: '',
    },
    chatSessionId: {
      type: String,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'actioned', 'dismissed'],
      default: 'pending',
      index: true,
    },
    reviewedAt: Date,
    reviewedBy: String,
  },
  {
    timestamps: true,
  }
);

// Compound index for duplicate report prevention
reportSchema.index({ reporterSocketId: 1, reportedSocketId: 1, createdAt: -1 });

// TTL index - auto delete reports after 30 days
reportSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2592000 });

const Report = mongoose.model('Report', reportSchema);

module.exports = Report;
