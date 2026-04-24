import React, { useState } from 'react';
import { useChat } from '../context/ChatContext';

const SUGGESTED = ['music', 'gaming', 'anime', 'coding', 'movies', 'sports', 'art', 'travel'];

export default function Landing() {
  const { connect } = useChat();
  const [interestInput, setInterestInput] = useState('');
  const [interests, setInterests] = useState([]);

  const addInterest = (val) => {
    const cleaned = val.trim().toLowerCase().slice(0, 30);
    if (!cleaned || interests.includes(cleaned) || interests.length >= 5) return;
    setInterests(prev => [...prev, cleaned]);
    setInterestInput('');
  };

  const removeInterest = (tag) => setInterests(prev => prev.filter(i => i !== tag));

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addInterest(interestInput);
    }
    if (e.key === 'Backspace' && !interestInput && interests.length > 0) {
      setInterests(prev => prev.slice(0, -1));
    }
  };

  return (
    <div className="landing">
      <div>
        <div className="landing-title">
          Talk to <span className="highlight">strangers</span>.<br />
          Stay anonymous.
        </div>
        <p className="landing-sub" style={{ marginTop: 16 }}>
          Random 1-on-1 chat. No account needed. No logs kept.<br />
          Just you and a stranger.
        </p>
      </div>

      <div className="interest-section">
        <div className="interest-label">Add interests (optional, up to 5)</div>
        <div className="interest-input-row">
          <input
            className="interest-input"
            value={interestInput}
            onChange={e => setInterestInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g. gaming, music..."
            maxLength={30}
          />
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => addInterest(interestInput)}
            disabled={!interestInput.trim() || interests.length >= 5}
          >
            Add
          </button>
        </div>

        {interests.length > 0 && (
          <div className="interest-tags">
            {interests.map(tag => (
              <span
                key={tag}
                className="interest-tag"
                onClick={() => removeInterest(tag)}
              >
                {tag}
                <span className="remove">✕</span>
              </span>
            ))}
          </div>
        )}

        <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
          Suggestions:
        </div>
        <div className="interest-tags">
          {SUGGESTED.filter(s => !interests.includes(s)).slice(0, 6).map(s => (
            <span
              key={s}
              className="interest-tag"
              style={{ opacity: 0.6, cursor: 'pointer' }}
              onClick={() => addInterest(s)}
            >
              + {s}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <button className="btn btn-primary btn-lg" onClick={() => connect(interests)}>
          Start Chatting →
        </button>
        <p style={{ fontSize: 11, color: 'var(--text3)' }}>
          By chatting, you agree to our{' '}
          <span style={{ color: 'var(--accent3)', cursor: 'pointer' }}>Terms</span>.
          Be kind. No spam.
        </p>
      </div>

      {/* Feature pills */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
        {[
          { icon: '🔒', label: 'Anonymous' },
          { icon: '⚡', label: 'Instant Match' },
          { icon: '🎯', label: 'Interest-based' },
          { icon: '🎙️', label: 'Voice Chat' },
          { icon: '🚀', label: 'No signup' },
        ].map(({ icon, label }) => (
          <div key={label} style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '5px 12px', borderRadius: 20,
            background: 'var(--bg2)', border: '1px solid var(--border)',
            fontSize: 11, color: 'var(--text3)',
          }}>
            <span>{icon}</span> {label}
          </div>
        ))}
      </div>
    </div>
  );
}
