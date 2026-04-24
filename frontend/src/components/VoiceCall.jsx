import React, { useState, useEffect, useRef } from 'react';
import socketService, { EVENTS } from '../services/socket.service';
import webRTCService from '../services/webrtc.service';

export default function VoiceCall({ active, onStart, onEnd }) {
  const [callState, setCallState] = useState('idle'); // idle | requesting | ringing | active
  const remoteAudioRef = useRef(null);

  useEffect(() => {
    webRTCService.onRemoteStream = (stream) => {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = stream;
      }
    };
    webRTCService.onCallEnd = () => {
      setCallState('idle');
      onEnd();
    };

    socketService.on(EVENTS.WEBRTC_CALL_REQUEST, () => {
      setCallState('ringing');
    });
    socketService.on(EVENTS.WEBRTC_CALL_ACCEPT, async () => {
      setCallState('active');
      await webRTCService.startCall();
      onStart();
    });
    socketService.on(EVENTS.WEBRTC_CALL_REJECT, () => {
      setCallState('idle');
    });
    socketService.on(EVENTS.WEBRTC_CALL_END, () => {
      setCallState('idle');
      onEnd();
    });

    return () => {
      socketService.off(EVENTS.WEBRTC_CALL_REQUEST);
      socketService.off(EVENTS.WEBRTC_CALL_ACCEPT);
      socketService.off(EVENTS.WEBRTC_CALL_REJECT);
      socketService.off(EVENTS.WEBRTC_CALL_END);
    };
  }, [onStart, onEnd]);

  const handleCallRequest = () => {
    socketService.emit(EVENTS.WEBRTC_CALL_REQUEST);
    setCallState('requesting');
  };

  const handleAccept = async () => {
    socketService.emit(EVENTS.WEBRTC_CALL_ACCEPT);
    setCallState('active');
    onStart();
  };

  const handleReject = () => {
    socketService.emit(EVENTS.WEBRTC_CALL_REJECT);
    setCallState('idle');
  };

  const handleEndCall = () => {
    webRTCService.endCall();
    setCallState('idle');
    onEnd();
  };

  return (
    <>
      <audio ref={remoteAudioRef} autoPlay />

      {callState === 'idle' && (
        <button
          className="btn btn-ghost btn-sm"
          onClick={handleCallRequest}
          title="Voice call"
        >
          🎙️
        </button>
      )}

      {callState === 'requesting' && (
        <button className="btn btn-ghost btn-sm" disabled style={{ opacity: 0.6 }}>
          📞 Calling...
        </button>
      )}

      {callState === 'ringing' && (
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-sm" style={{ background: 'var(--green)', color: '#000', border: 'none' }} onClick={handleAccept}>
            ✓ Accept
          </button>
          <button className="btn btn-danger btn-sm" onClick={handleReject}>
            ✕ Decline
          </button>
        </div>
      )}

      {callState === 'active' && (
        <button className="btn btn-danger btn-sm" onClick={handleEndCall}>
          📵 End Call
        </button>
      )}
    </>
  );
}
