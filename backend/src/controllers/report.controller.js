const Report = require('../models/Report');
const matchmaking = require('../services/matchmaking.service');
const profanity = require('../services/profanity.service');
const logger = require('../utils/logger');

exports.submitReport = async (req, res) => {
  try {
    const { reportedSocketId, reason, description, chatSessionId } = req.body;
    const reporterIp = req.ip || req.headers['x-forwarded-for'];

    if (!reportedSocketId || !reason) {
      return res.status(400).json({ error: 'reportedSocketId and reason are required' });
    }

    const validReasons = ['spam', 'harassment', 'inappropriate_content', 'hate_speech', 'other'];
    if (!validReasons.includes(reason)) {
      return res.status(400).json({ error: 'Invalid reason' });
    }

    const report = await Report.create({
      reporterSocketId: req.body.reporterSocketId || 'anonymous',
      reportedSocketId,
      reporterIp,
      reason,
      description: profanity.sanitize(description || '').slice(0, 500),
      chatSessionId,
    });

    logger.info(`Report submitted: ${report._id}`);
    res.status(201).json({ success: true, reportId: report._id });
  } catch (err) {
    logger.error('submitReport error:', err);
    res.status(500).json({ error: 'Failed to submit report' });
  }
};

exports.getStats = async (req, res) => {
  try {
    const adminSecret = req.headers['x-admin-secret'];
    if (adminSecret !== process.env.ADMIN_SECRET) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const [onlineCount, queueLength, totalReports, pendingReports] = await Promise.all([
      matchmaking.getOnlineCount(),
      matchmaking.getQueueLength(),
      Report.countDocuments(),
      Report.countDocuments({ status: 'pending' }),
    ]);

    res.json({
      online: onlineCount,
      queued: queueLength,
      reports: {
        total: totalReports,
        pending: pendingReports,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error('getStats error:', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

exports.getReports = async (req, res) => {
  try {
    const adminSecret = req.headers['x-admin-secret'];
    if (adminSecret !== process.env.ADMIN_SECRET) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const status = req.query.status || 'pending';

    const reports = await Report.find({ status })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await Report.countDocuments({ status });

    res.json({ reports, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    logger.error('getReports error:', err);
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
};

exports.updateReport = async (req, res) => {
  try {
    const adminSecret = req.headers['x-admin-secret'];
    if (adminSecret !== process.env.ADMIN_SECRET) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['reviewed', 'actioned', 'dismissed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const report = await Report.findByIdAndUpdate(
      id,
      { status, reviewedAt: new Date() },
      { new: true }
    );

    if (!report) return res.status(404).json({ error: 'Report not found' });

    res.json({ success: true, report });
  } catch (err) {
    logger.error('updateReport error:', err);
    res.status(500).json({ error: 'Failed to update report' });
  }
};
