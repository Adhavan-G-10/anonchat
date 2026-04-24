import React, { useState } from 'react';

const REASONS = [
  { id: 'spam', label: '🚫 Spam or bot' },
  { id: 'harassment', label: '😡 Harassment' },
  { id: 'inappropriate_content', label: '🔞 Inappropriate content' },
  { id: 'hate_speech', label: '⚠️ Hate speech' },
  { id: 'other', label: '📋 Other' },
];

export default function ReportModal({ onReport, onClose }) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <h3>⚑ Report User</h3>
        <p style={{ fontSize: 12, color: 'var(--text3)' }}>
          Select a reason for this report. We review all reports.
        </p>

        <div className="modal-options">
          {REASONS.map(r => (
            <button
              key={r.id}
              className={`modal-option ${reason === r.id ? 'selected' : ''}`}
              onClick={() => setReason(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>

        <textarea
          className="modal-desc"
          placeholder="Additional details (optional)..."
          value={description}
          onChange={e => setDescription(e.target.value)}
          maxLength={500}
        />

        <div className="modal-actions">
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-danger"
            onClick={() => onReport(reason, description)}
            disabled={!reason}
          >
            Submit Report
          </button>
        </div>
      </div>
    </div>
  );
}
