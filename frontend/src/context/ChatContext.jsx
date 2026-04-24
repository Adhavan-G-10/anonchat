import React, { createContext, useContext, useReducer, useCallback, useRef } from 'react';
import socketService, { EVENTS } from '../services/socket.service';

const ChatContext = createContext(null);

const initialState = {
  connectionStatus: 'idle', // idle | connecting | connected | queued | chatting | disconnected
  messages: [],
  partnerTyping: false,
  onlineCount: 0,
  sessionId: null,
  error: null,
  interests: [],
  queuePosition: null,
};

function chatReducer(state, action) {
  switch (action.type) {
    case 'SET_STATUS':
      return { ...state, connectionStatus: action.payload };
    case 'ADD_MESSAGE':
      return { ...state, messages: [...state.messages, action.payload] };
    case 'CLEAR_MESSAGES':
      return { ...state, messages: [] };
    case 'SET_PARTNER_TYPING':
      return { ...state, partnerTyping: action.payload };
    case 'SET_ONLINE_COUNT':
      return { ...state, onlineCount: action.payload };
    case 'SET_SESSION':
      return { ...state, sessionId: action.payload, messages: [] };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'SET_INTERESTS':
      return { ...state, interests: action.payload };
    case 'SET_QUEUE_POSITION':
      return { ...state, queuePosition: action.payload };
    case 'RESET':
      return { ...initialState, onlineCount: state.onlineCount };
    default:
      return state;
  }
}

export const ChatProvider = ({ children }) => {
  const [state, dispatch] = useReducer(chatReducer, initialState);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  const setupSocketListeners = useCallback(() => {
    const socket = socketService.socket;
    if (!socket) return;

    socket.on(EVENTS.MATCH_FOUND, ({ sessionId, message }) => {
      dispatch({ type: 'SET_SESSION', payload: sessionId });
      dispatch({ type: 'SET_STATUS', payload: 'chatting' });
      dispatch({ type: 'SET_QUEUE_POSITION', payload: null });
      dispatch({
        type: 'ADD_MESSAGE',
        payload: { id: Date.now(), text: message, type: 'system', timestamp: Date.now() },
      });
    });

    socket.on(EVENTS.RECEIVE_MESSAGE, (msg) => {
      dispatch({ type: 'ADD_MESSAGE', payload: msg });
    });

    socket.on(EVENTS.PARTNER_TYPING, () => {
      dispatch({ type: 'SET_PARTNER_TYPING', payload: true });
    });

    socket.on(EVENTS.PARTNER_STOP_TYPING, () => {
      dispatch({ type: 'SET_PARTNER_TYPING', payload: false });
    });

    socket.on(EVENTS.PARTNER_DISCONNECTED, ({ message }) => {
      dispatch({ type: 'SET_PARTNER_TYPING', payload: false });
      dispatch({ type: 'SET_STATUS', payload: 'queued' });
      dispatch({
        type: 'ADD_MESSAGE',
        payload: { id: Date.now(), text: message, type: 'system', timestamp: Date.now() },
      });
    });

    socket.on(EVENTS.PARTNER_LEFT, ({ message }) => {
      dispatch({ type: 'SET_PARTNER_TYPING', payload: false });
      dispatch({ type: 'SET_STATUS', payload: 'queued' });
      dispatch({
        type: 'ADD_MESSAGE',
        payload: { id: Date.now(), text: message, type: 'system', timestamp: Date.now() },
      });
    });

    socket.on(EVENTS.QUEUED, ({ position }) => {
      dispatch({ type: 'SET_STATUS', payload: 'queued' });
      dispatch({ type: 'SET_QUEUE_POSITION', payload: position });
    });

    socket.on(EVENTS.ONLINE_COUNT, ({ count }) => {
      dispatch({ type: 'SET_ONLINE_COUNT', payload: count });
    });

    socket.on(EVENTS.ERROR, ({ message }) => {
      dispatch({ type: 'SET_ERROR', payload: message });
    });

    socket.on('connect', () => {
      dispatch({ type: 'SET_STATUS', payload: 'connected' });
      dispatch({ type: 'SET_ERROR', payload: null });
    });

    socket.on('disconnect', () => {
      dispatch({ type: 'SET_STATUS', payload: 'disconnected' });
    });

    socket.on('connect_error', () => {
      dispatch({ type: 'SET_ERROR', payload: 'Connection failed. Retrying...' });
    });

    socket.on('report_submitted', () => {
      // handled by toast in component
    });
  }, []);

  const connect = useCallback((interests = []) => {
    dispatch({ type: 'SET_STATUS', payload: 'connecting' });
    dispatch({ type: 'SET_INTERESTS', payload: interests });
    
    socketService.connect();
    setupSocketListeners();
    
    // Small delay to ensure connection before emitting
    setTimeout(() => {
      socketService.emit(EVENTS.JOIN_QUEUE, { interests });
    }, 500);
  }, [setupSocketListeners]);

  const sendMessage = useCallback((text) => {
    if (!text.trim()) return;
    socketService.emit(EVENTS.SEND_MESSAGE, { text });
    // Stop typing
    if (isTypingRef.current) {
      socketService.emit(EVENTS.STOP_TYPING);
      isTypingRef.current = false;
    }
  }, []);

  const handleTyping = useCallback(() => {
    if (!isTypingRef.current) {
      socketService.emit(EVENTS.TYPING);
      isTypingRef.current = true;
    }
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketService.emit(EVENTS.STOP_TYPING);
      isTypingRef.current = false;
    }, 1500);
  }, []);

  const nextUser = useCallback((interests = []) => {
    dispatch({ type: 'SET_PARTNER_TYPING', payload: false });
    socketService.emit(EVENTS.NEXT_USER, { interests });
  }, []);

  const reportUser = useCallback((reason, description = '') => {
    socketService.emit(EVENTS.REPORT_USER, { reason, description });
  }, []);

  const disconnect = useCallback(() => {
    socketService.disconnect();
    dispatch({ type: 'RESET' });
  }, []);

  return (
    <ChatContext.Provider value={{
      state,
      connect,
      sendMessage,
      handleTyping,
      nextUser,
      reportUser,
      disconnect,
    }}>
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
};
