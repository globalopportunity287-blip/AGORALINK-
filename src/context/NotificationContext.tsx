import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { onMessage } from 'firebase/messaging';
import { messagingInstance } from '../firebase/firebase';
import {
  subscribeToNotifications,
  markNotificationAsRead,
} from '../firebase/firestoreService';
import type { AppNotification } from '../firebase/types';
import { useAuth } from './AuthContext';

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  soundEnabled: boolean;
  toggleSound: () => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  activeAlert: AppNotification | null;
  dismissAlert: () => void;
  playNotificationSound: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

// Web Audio API notification chime generator (reliable, no external CDN needed)
function playSynthesizedChime() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Tone 1: E6
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(1318.51, now);
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    // Tone 2: G#6 (harmonic chime)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1661.22, now + 0.08);
    gain2.gain.setValueAtTime(0.15, now + 0.08);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.08);
    osc2.stop(now + 0.55);
  } catch (err) {
    // Audio context might be restricted before user gesture
  }
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { userProfile } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [activeAlert, setActiveAlert] = useState<AppNotification | null>(null);
  const previousNotifIdsRef = useRef<Set<string>>(new Set());
  const alertTimerRef = useRef<NodeJS.Timeout | null>(null);

  const toggleSound = () => setSoundEnabled((prev) => !prev);

  const playNotificationSound = () => {
    if (soundEnabled) {
      playSynthesizedChime();
    }
  };

  const triggerAlertBanner = (notif: AppNotification) => {
    setActiveAlert(notif);
    playNotificationSound();
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => {
      setActiveAlert(null);
    }, 5000);
  };

  const dismissAlert = () => {
    setActiveAlert(null);
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
  };

  // Subscribe to Firestore notifications in real-time
  useEffect(() => {
    if (!userProfile) {
      setNotifications([]);
      return;
    }

    let initialLoad = true;
    const unsub = subscribeToNotifications(userProfile.uid, (notifs) => {
      setNotifications(notifs);

      if (initialLoad) {
        // Record existing IDs so we only alert for NEW notifications arriving in real time
        notifs.forEach((n) => previousNotifIdsRef.current.add(n.id));
        initialLoad = false;
      } else {
        const newlyAdded = notifs.filter((n) => !previousNotifIdsRef.current.has(n.id));
        if (newlyAdded.length > 0) {
          const newest = newlyAdded[0];
          triggerAlertBanner(newest);
          newlyAdded.forEach((n) => previousNotifIdsRef.current.add(n.id));
        }
      }
    });

    return () => {
      if (unsub) unsub();
    };
  }, [userProfile?.uid]);

  // Listen to FCM foreground onMessage events if supported
  useEffect(() => {
    if (!messagingInstance) return;

    try {
      const unsubFCM = onMessage(messagingInstance, (payload) => {
        console.log('Foreground FCM received:', payload);
        const fcmNotif: AppNotification = {
          id: `fcm_${Date.now()}`,
          targetUserId: userProfile?.uid || 'all',
          type: 'broadcast',
          title: payload.notification?.title || 'Notification AgoraLink',
          message: payload.notification?.body || 'Nouveau message ou alerte en direct',
          read: false,
          createdAt: new Date().toISOString(),
        };
        triggerAlertBanner(fcmNotif);
      });

      return () => unsubFCM();
    } catch (err) {
      console.warn('FCM onMessage registration note:', err);
    }
  }, [userProfile?.uid]);

  const markAsRead = async (id: string) => {
    await markNotificationAsRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllAsRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    for (const n of unread) {
      await markNotificationAsRead(n.id);
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        soundEnabled,
        toggleSound,
        markAsRead,
        markAllAsRead,
        activeAlert,
        dismissAlert,
        playNotificationSound,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}
