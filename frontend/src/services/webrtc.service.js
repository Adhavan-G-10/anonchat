import socketService, { EVENTS } from './socket.service';

const ICE_SERVERS = {
  iceServers: [
    { urls: process.env.REACT_APP_STUN_SERVER || 'stun:stun.l.google.com:19302' },
    process.env.REACT_APP_TURN_SERVER ? {
      urls: process.env.REACT_APP_TURN_SERVER,
      username: process.env.REACT_APP_TURN_USERNAME,
      credential: process.env.REACT_APP_TURN_CREDENTIAL,
    } : null,
  ].filter(Boolean),
};

class WebRTCService {
  constructor() {
    this.peerConnection = null;
    this.localStream = null;
    this.onRemoteStream = null;
    this.onCallEnd = null;
    this._setupSignaling();
  }

  _setupSignaling() {
    socketService.on(EVENTS.WEBRTC_OFFER, async (offer) => {
      await this._handleOffer(offer);
    });
    socketService.on(EVENTS.WEBRTC_ANSWER, async (answer) => {
      await this.peerConnection?.setRemoteDescription(answer);
    });
    socketService.on(EVENTS.WEBRTC_ICE, async (candidate) => {
      await this.peerConnection?.addIceCandidate(candidate);
    });
    socketService.on(EVENTS.WEBRTC_CALL_END, () => {
      this.endCall();
      this.onCallEnd?.();
    });
  }

  async startCall() {
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this._createPeerConnection();
      this.localStream.getTracks().forEach(track =>
        this.peerConnection.addTrack(track, this.localStream)
      );
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);
      socketService.emit(EVENTS.WEBRTC_OFFER, offer);
      return this.localStream;
    } catch (err) {
      console.error('startCall failed:', err);
      throw err;
    }
  }

  async _handleOffer(offer) {
    this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    this._createPeerConnection();
    this.localStream.getTracks().forEach(track =>
      this.peerConnection.addTrack(track, this.localStream)
    );
    await this.peerConnection.setRemoteDescription(offer);
    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);
    socketService.emit(EVENTS.WEBRTC_ANSWER, answer);
  }

  _createPeerConnection() {
    this.peerConnection = new RTCPeerConnection(ICE_SERVERS);

    this.peerConnection.onicecandidate = ({ candidate }) => {
      if (candidate) socketService.emit(EVENTS.WEBRTC_ICE, candidate);
    };

    this.peerConnection.ontrack = ({ streams }) => {
      this.onRemoteStream?.(streams[0]);
    };

    this.peerConnection.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(this.peerConnection?.connectionState)) {
        this.endCall();
        this.onCallEnd?.();
      }
    };
  }

  endCall() {
    this.localStream?.getTracks().forEach(t => t.stop());
    this.peerConnection?.close();
    this.localStream = null;
    this.peerConnection = null;
    socketService.emit(EVENTS.WEBRTC_CALL_END);
  }
}

export const webRTCService = new WebRTCService();
export default webRTCService;
