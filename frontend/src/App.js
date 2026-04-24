import React from 'react';
import { ChatProvider, useChat } from './context/ChatContext';
import Landing from './components/Landing';
import ChatWindow from './components/ChatWindow';
import './styles/main.css';

function AppContent() {
  const { state, disconnect } = useChat();
  const { connectionStatus, onlineCount, error } = state;

  const isLanding = connectionStatus === 'idle' || connectionStatus === 'disconnected';

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div
          className="header-logo"
          style={{ cursor: !isLanding ? 'pointer' : 'default' }}
          onClick={!isLanding ? disconnect : undefined}
          title={!isLanding ? 'Back to home' : ''}
        >
          anon<span>chat</span>
          {!isLanding && (
            <span style={{ fontSize: 11, color: 'var(--text3)', marginLeft: 8, fontFamily: 'inherit' }}>
              ← home
            </span>
          )}
        </div>

        <div className="header-stats">
          <div className="online-badge">
            <div className="online-dot" />
            <span>{onlineCount.toLocaleString()} online</span>
          </div>
        </div>
      </header>

      {/* Error banner */}
      {error && <div className="error-banner">{error}</div>}

      {/* Main content */}
      {isLanding ? <Landing /> : <ChatWindow />}
    </div>
  );
}

export default function App() {
  return (
    <ChatProvider>
      <AppContent />
    </ChatProvider>
  );
}
