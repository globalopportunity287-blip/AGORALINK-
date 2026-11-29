import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import {
  subscribeToNotifications,
  markNotificationAsRead,
  markAllNotificationsRead,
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

function playSynthesizedChime() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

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
  } catch {
    // Audio context might be restricted before user gesture
  }
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { userProfile } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [activeAlert, setActiveAlert] = useState<AppNotification | null>(null);
  const previousNotifIdsRef = useRef<Set<string>>(new Set());
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    if (!userProfile) {
      setNotifications([]);
      previousNotifIdsRef.current.clear();
      return;
    }

    let initialLoad = true;
    const unsub = subscribeToNotifications(userProfile.uid, (notifs) => {
      setNotifications(notifs);

      if (initialLoad) {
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

  const markAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await markNotificationAsRead(id);
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await markAllNotificationsRead();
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
