import { apiFetch, getAuthToken, onAuthTokenChange } from './authTokenStore';

export type RealtimeEventType =
  | '*'
  | 'auth:ok'
  | 'presence:update'
  | 'user:updated'
  | 'post:created'
  | 'post:updated'
  | 'post:deleted'
  | 'comment:created'
  | 'comment:updated'
  | 'story:created'
  | 'story:updated'
  | 'reel:updated'
  | 'announcement:created'
  | 'friends:updated'
  | 'block:updated'
  | 'conversation:updated'
  | 'message:new'
  | 'message:receipt'
  | 'message:deleted'
  | 'typing:update'
  | 'notification:new'
  | 'sync:tick';

export type RealtimeHandler = (event: any) => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Map<RealtimeEventType, Set<RealtimeHandler>>();
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private started = false;
  private wsConnected = false;

  start() {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    onAuthTokenChange((token) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN && token) {
        this.ws.send(JSON.stringify({ type: 'auth', token }));
      } else if (token && !this.wsConnected) {
        this.connectWebSocket();
      }
      // Trigger immediate sync on login/logout
      this.emitLocal({ type: 'sync:tick', reason: 'auth-change' });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (!this.wsConnected) {
          this.connectWebSocket();
        }
        this.emitLocal({ type: 'sync:tick', reason: 'visibility' });
      }
    });

    this.connectWebSocket();
    this.startAdaptivePolling();
  }

  private connectWebSocket() {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.wsConnected = true;
        this.reconnectAttempts = 0;
        const token = getAuthToken();
        if (token) {
          socket.send(JSON.stringify({ type: 'auth', token }));
        }
        this.startHeartbeat();
      };

      socket.onmessage = (msgEvent) => {
        try {
          const payload = JSON.parse(msgEvent.data);
          if (payload && payload.type && payload.type !== 'pong') {
            this.emitLocal(payload);
          }
        } catch {
          // ignore non-JSON
        }
      };

      socket.onclose = () => {
        this.wsConnected = false;
        this.stopHeartbeat();
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        this.wsConnected = false;
      };
    } catch {
      this.wsConnected = false;
      this.scheduleReconnect();
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);
  }

  private stopHeartbeat() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    const delay = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectWebSocket();
    }, delay);
  }

  // Adaptive polling fallback (active at 4s when WS is offline e.g. Vercel serverless; gentle 15s safety reconcile when WS is open)
  private startAdaptivePolling() {
    if (this.pollTimer) return;
    let tickCount = 0;
    this.pollTimer = setInterval(() => {
      tickCount += 1;
      if (document.visibilityState === 'hidden') return;
      if (!this.wsConnected || tickCount % 4 === 0) {
        this.emitLocal({ type: 'sync:tick', reason: this.wsConnected ? 'reconcile' : 'poll-fallback' });
      }
    }, 4000);
  }

  private emitLocal(event: { type: string; [key: string]: unknown }) {
    const specific = this.listeners.get(event.type as RealtimeEventType);
    specific?.forEach((cb) => {
      try {
        cb(event);
      } catch {
        // isolate listener error
      }
    });
    const wildcard = this.listeners.get('*');
    wildcard?.forEach((cb) => {
      try {
        cb(event);
      } catch {
        // isolate listener error
      }
    });
  }

  subscribe(eventType: RealtimeEventType, handler: RealtimeHandler): () => void {
    this.start();
    let set = this.listeners.get(eventType);
    if (!set) {
      set = new Set();
      this.listeners.set(eventType, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  sendTyping(conversationId: string, isTyping: boolean) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && getAuthToken()) {
      this.ws.send(JSON.stringify({ type: 'typing', conversationId, isTyping }));
    }
  }

  async fetchDelta(activeConversationId?: string) {
    const qs = activeConversationId ? `?conversationId=${encodeURIComponent(activeConversationId)}` : '';
    return apiFetch(`/api/realtime/sync${qs}`);
  }
}

export const realtimeClient = new RealtimeClient();
