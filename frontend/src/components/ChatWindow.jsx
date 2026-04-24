import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useChat } from '../context/ChatContext';
import ReportModal from './ReportModal';
import VoiceCall from './VoiceCall';

const formatTime = (ts) => {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export default function ChatWindow() {
  const { state, sendMessage, handleTyping, nextUser, reportUser } = useChat();
  const { messages, partnerTyping, connectionStatus, interests } = state;

  const [input, setInput] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const isChatting = connectionStatus === 'chatting';
  const isQueued = connectionStatus === 'queued';

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping]);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || !isChatting) return;
    sendMessage(trimmed);
    setInput('');
    textareaRef.current?.focus();
  }, [input, isChatting, sendMessage]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (isChatting) handleTyping();
  };

  const handleNext = () => {
    setVoiceActive(false);
    nextUser(interests);
  };

  const statusLabel = {
    connecting: 'Connecting...',
    connected: 'Connected',
    queued: 'Finding a match...',
    chatting: 'In chat',
    disconnected: 'Disconnected',
  }[connectionStatus] || connectionStatus;

  return (
    <div className="chat-container">
      {/* Toolbar */}
      <div className="chat-toolbar">
        <div className="chat-status">
          <div className={`status-dot ${connectionStatus}`} />
          <span>{statusLabel}</span>
          {state.queuePosition && (
            <span style={{ color: 'var(--yellow)', fontSize: 11 }}>
              #{state.queuePosition} in queue
            </span>
          )}
        </div>
        <div className="chat-toolbar-actions">
          {isChatting && (
            <>
              <VoiceCall
                active={voiceActive}
                onStart={() => setVoiceActive(true)}
                onEnd={() => setVoiceActive(false)}
              />
              <button className="btn btn-danger" onClick={() => setShowReport(true)}>
                ⚑ Report
              </button>
            </>
          )}
          <button className="btn btn-next" onClick={handleNext} disabled={!isChatting && !isQueued}>
            Next →
          </button>
        </div>
      </div>

      {/* Voice bar */}
      {voiceActive && (
        <div className="voice-bar">
          <div className="voice-waves">
            {[0,1,2,3,4].map(i => <div key={i} className="voice-wave" />)}
          </div>
          <span>Voice connected</span>
        </div>
      )}

      {/* Messages */}
      {isQueued && messages.filter(m => m.type !== 'system').length === 0 ? (
        <div className="queue-overlay">
          <div className="queue-spinner" />
          <div className="queue-text">
            <h3>Finding your match...</h3>
            <p>Connecting you to a random stranger</p>
            {interests.length > 0 && (
              <p style={{ marginTop: 8, color: 'var(--accent3)', fontSize: 12 }}>
                Interests: {interests.join(', ')}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="messages-area">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`message ${
                msg.type === 'system' ? 'system' : msg.fromSelf ? 'self' : 'partner'
              }`}
            >
              <div className="message-bubble">{msg.text}</div>
              {msg.type !== 'system' && (
                <div className="message-time">{formatTime(msg.timestamp)}</div>
              )}
            </div>
          ))}

          {/* Typing indicator */}
          <div className="typing-indicator" style={{ opacity: partnerTyping ? 1 : 0, transition: 'opacity 0.2s' }}>
            <div className="typing-dots">
              <div className="typing-dot" />
              <div className="typing-dot" />
              <div className="typing-dot" />
            </div>
            <span>Stranger is typing</span>
          </div>

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Input */}
      <div className="input-area">
        <textarea
          ref={textareaRef}
          className="message-input"
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={isChatting ? 'Type a message...' : 'Waiting for connection...'}
          disabled={!isChatting}
          rows={1}
          style={{ height: 'auto' }}
          onInput={(e) => {
            e.target.style.height = 'auto';
            e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
          }}
        />
        <button
          className="send-btn"
          onClick={handleSend}
          disabled={!isChatting || !input.trim()}
          title="Send"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>

      {/* Report Modal */}
      {showReport && (
        <ReportModal
          onReport={(reason, desc) => {
            reportUser(reason, desc);
            setShowReport(false);
          }}
          onClose={() => setShowReport(false)}
        />
      )}
    </div>
  );
}
