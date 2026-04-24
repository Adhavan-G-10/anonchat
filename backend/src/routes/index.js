const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const reportController = require('../controllers/report.controller');

const reportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5,
  message: { error: 'Too many reports. Please wait.' },
});

// Reports
router.post('/report', reportLimiter, reportController.submitReport);

// Admin stats
router.get('/stats', reportController.getStats);
router.get('/admin/reports', reportController.getReports);
router.patch('/admin/reports/:id', reportController.updateReport);

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

module.exports = router;
