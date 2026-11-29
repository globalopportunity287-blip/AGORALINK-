import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { eq } from 'drizzle-orm';
import { verifyAnyBearerToken } from '../middleware/auth.ts';
import { db } from '../db/index.ts';
import { profiles, conversationMembers } from '../db/schema.ts';

interface ExtendedWebSocket extends WebSocket {
  userId?: string;
  isAlive?: boolean;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private userSockets = new Map<string, Set<ExtendedWebSocket>>();
  private allSockets = new Set<ExtendedWebSocket>();

  init(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: ExtendedWebSocket) => {
      ws.isAlive = true;
      this.allSockets.add(ws);

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', async (raw) => {
        try {
          const data = JSON.parse(raw.toString());
          if (data.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
            return;
          }

          if (data.type === 'auth' && typeof data.token === 'string') {
            const user = await verifyAnyBearerToken(data.token);
            if (!user) {
              ws.send(JSON.stringify({ type: 'auth:error', message: 'Invalid token' }));
              return;
            }
            this.attachUserSocket(user.uid, ws);
            ws.send(JSON.stringify({ type: 'auth:ok', userId: user.uid, ts: Date.now() }));
            return;
          }

          if (data.type === 'typing' && ws.userId && typeof data.conversationId === 'string') {
            await this.handleTypingEvent(ws.userId, data.conversationId, Boolean(data.isTyping));
          }
        } catch {
          // Ignore malformed JSON payloads
        }
      });

      ws.on('close', () => {
        this.allSockets.delete(ws);
        if (ws.userId) {
          this.detachUserSocket(ws.userId, ws);
        }
      });

      ws.on('error', () => {
        this.allSockets.delete(ws);
        if (ws.userId) {
          this.detachUserSocket(ws.userId, ws);
        }
      });
    });

    // Heartbeat interval to clean up dead sockets
    const interval = setInterval(() => {
      this.wss?.clients.forEach((client) => {
        const ext = client as ExtendedWebSocket;
        if (ext.isAlive === false) {
          this.allSockets.delete(ext);
          if (ext.userId) this.detachUserSocket(ext.userId, ext);
          return ext.terminate();
        }
        ext.isAlive = false;
        ext.ping();
      });
    }, 30000);

    this.wss.on('close', () => {
      clearInterval(interval);
    });
  }

  private async attachUserSocket(userId: string, ws: ExtendedWebSocket) {
    if (ws.userId && ws.userId !== userId) {
      this.detachUserSocket(ws.userId, ws);
    }
    ws.userId = userId;
    let set = this.userSockets.get(userId);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set();
      this.userSockets.set(userId, set);
    }
    set.add(ws);

    if (wasOffline) {
      try {
        await db
          .update(profiles)
          .set({ isOnline: true, lastSeenAt: new Date(), updatedAt: new Date() })
          .where(eq(profiles.userId, userId));
      } catch {
        // non-blocking
      }
      this.broadcastAll({ type: 'presence:update', userId, isOnline: true, lastSeenAt: new Date().toISOString() });
    }
  }

  private async detachUserSocket(userId: string, ws: ExtendedWebSocket) {
    const set = this.userSockets.get(userId);
    if (!set) return;
    set.delete(ws);
    if (set.size === 0) {
      this.userSockets.delete(userId);
      const now = new Date();
      try {
        await db
          .update(profiles)
          .set({ isOnline: false, lastSeenAt: now, updatedAt: now })
          .where(eq(profiles.userId, userId));
      } catch {
        // non-blocking
      }
      this.broadcastAll({ type: 'presence:update', userId, isOnline: false, lastSeenAt: now.toISOString() });
    }
  }

  private async handleTypingEvent(senderId: string, conversationId: string, isTyping: boolean) {
    try {
      const members = await db
        .select()
        .from(conversationMembers)
        .where(eq(conversationMembers.conversationId, conversationId));
      const isMember = members.some((m) => m.userId === senderId);
      if (!isMember) return;

      const recipients = members.filter((m) => m.userId !== senderId).map((m) => m.userId);
      this.emitToUsers(recipients, {
        type: 'typing:update',
        conversationId,
        userId: senderId,
        isTyping,
      });
    } catch {
      // non-blocking
    }
  }

  isUserOnline(userId: string): boolean {
    const set = this.userSockets.get(userId);
    return Boolean(set && set.size > 0);
  }

  emitToUser(userId: string, payload: Record<string, unknown>) {
    const set = this.userSockets.get(userId);
    if (!set) return;
    const serialized = JSON.stringify(payload);
    for (const sock of set) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(serialized);
      }
    }
  }

  emitToUsers(userIds: string[], payload: Record<string, unknown>) {
    const serialized = JSON.stringify(payload);
    const seen = new Set<string>();
    for (const uid of userIds) {
      if (seen.has(uid)) continue;
      seen.add(uid);
      const set = this.userSockets.get(uid);
      if (!set) continue;
      for (const sock of set) {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(serialized);
        }
      }
    }
  }

  broadcastAll(payload: Record<string, unknown>) {
    const serialized = JSON.stringify(payload);
    for (const sock of this.allSockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(serialized);
      }
    }
  }
}

export const wsHub = new RealtimeHub();
