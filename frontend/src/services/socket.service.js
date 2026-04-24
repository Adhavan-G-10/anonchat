import { io } from 'socket.io-client';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';

export const EVENTS = {
  JOIN_QUEUE: 'join_queue',
  SEND_MESSAGE: 'send_message',
  TYPING: 'typing',
  STOP_TYPING: 'stop_typing',
  NEXT_USER: 'next_user',
  REPORT_USER: 'report_user',
  MATCH_FOUND: 'match_found',
  RECEIVE_MESSAGE: 'receive_message',
  PARTNER_TYPING: 'partner_typing',
  PARTNER_STOP_TYPING: 'partner_stop_typing',
  PARTNER_DISCONNECTED: 'partner_disconnected',
  PARTNER_LEFT: 'partner_left',
  QUEUED: 'queued',
  ERROR: 'error',
  ONLINE_COUNT: 'online_count',
  // WebRTC
  WEBRTC_OFFER: 'webrtc_offer',
  WEBRTC_ANSWER: 'webrtc_answer',
  WEBRTC_ICE: 'webrtc_ice_candidate',
  WEBRTC_CALL_REQUEST: 'webrtc_call_request',
  WEBRTC_CALL_ACCEPT: 'webrtc_call_accept',
  WEBRTC_CALL_REJECT: 'webrtc_call_reject',
  WEBRTC_CALL_END: 'webrtc_call_end',
};

class SocketService {
  constructor() {
    this.socket = null;
  }

  connect() {
    if (this.socket?.connected) return this.socket;

    this.socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 10000,
    });

    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  emit(event, data) {
    this.socket?.emit(event, data);
  }

  on(event, handler) {
    this.socket?.on(event, handler);
  }

  off(event, handler) {
    this.socket?.off(event, handler);
  }

  get id() {
    return this.socket?.id;
  }

  get connected() {
    return this.socket?.connected || false;
  }
}

export const socketService = new SocketService();
export default socketService;
