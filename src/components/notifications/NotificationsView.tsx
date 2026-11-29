import React, { useState } from 'react';
import {
  Bell,
  Heart,
  MessageCircle,
  Megaphone,
  CheckCheck,
  Volume2,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';

interface NotificationsViewProps {
  onNavigateTab: (tab: string) => void;
}

export function NotificationsView({ onNavigateTab }: NotificationsViewProps) {
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    soundEnabled,
    toggleSound,
    playNotificationSound,
  } = useNotifications();

  const [activeFilter, setActiveFilter] = useState<'all' | 'unread' | 'broadcast'>('all');

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'unread') return !n.read;
    if (activeFilter === 'broadcast') return n.type === 'broadcast' || n.type === 'admin';
    return true;
  });

  const getIconForType = (type: string) => {
    switch (type) {
      case 'like':
      case 'reaction':
        return <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />;
      case 'comment':
      case 'reply':
        return <MessageCircle className="w-4 h-4 text-blue-500" />;
      case 'message':
      case 'conversation':
        return <MessageCircle className="w-4 h-4 text-emerald-500" />;
      case 'friend_request':
      case 'friend_accept':
        return <Sparkles className="w-4 h-4 text-blue-600" />;
      case 'broadcast':
      case 'admin':
        return <Megaphone className="w-4 h-4 text-amber-500" />;
      default:
        return <Bell className="w-4 h-4 text-indigo-500" />;
    }
  };

  const formatRelativeTime = (isoString?: string) => {
    if (!isoString) return "À l'instant";
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "À l'instant";
    if (diffMins < 60) return `${diffMins} min`;
    if (diffHours < 24) return `${diffHours} h`;
    return `${diffDays} j`;
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 md:p-6 space-y-5">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Centre de notifications</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-xs font-bold">
                {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Mises à jour en direct avec alertes sonores et visuelles
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={playNotificationSound}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition"
            title="Tester le carillon sonore"
          >
            <Volume2 className="w-4 h-4 text-blue-600" />
            <span className="hidden sm:inline">Tester son</span>
          </button>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="p-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Tout marquer lu</span>
            </button>
          )}
        </div>
      </div>

      {/* FILTER BUTTONS */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          onClick={() => setActiveFilter('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeFilter === 'all'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Toutes ({notifications.length})
        </button>
        <button
          onClick={() => setActiveFilter('unread')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeFilter === 'unread'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Non lues ({unreadCount})
        </button>
        <button
          onClick={() => setActiveFilter('broadcast')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeFilter === 'broadcast'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Annonces Admin
        </button>
      </div>

      {/* NOTIFICATIONS LIST */}
      <div className="space-y-2.5">
        {filteredNotifications.map((n) => {
          const isBroadcast = n.type === 'broadcast' || n.type === 'admin';
          return (
            <div
              key={n.id}
              onClick={() => {
                if (!n.read) markAsRead(n.id);
                if (n.targetLink) {
                  onNavigateTab(n.targetLink);
                } else if (n.type === 'message' || n.type === 'conversation') {
                  onNavigateTab('Messages');
                } else if (n.type === 'friend_request' || n.type === 'friend_accept') {
                  onNavigateTab('Amis');
                } else if (n.type === 'like' || n.type === 'reaction' || n.type === 'comment' || n.type === 'reply') {
                  onNavigateTab('Accueil');
                }
              }}
              className={`p-4 rounded-2xl border transition cursor-pointer flex items-start gap-3.5 ${
                !n.read
                  ? isBroadcast
                    ? 'bg-amber-50/70 border-amber-200/80 shadow-xs'
                    : 'bg-blue-50/50 border-blue-200/60 shadow-xs'
                  : 'bg-white border-slate-200/80 hover:bg-slate-50'
              }`}
            >
              {/* SENDER PHOTO OR TYPE ICON */}
              {n.senderPhoto ? (
                <div className="relative shrink-0">
                  <img
                    src={n.senderPhoto}
                    alt={n.senderName || 'Expéditeur'}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white shadow-xs flex items-center justify-center">
                    {getIconForType(n.type)}
                  </div>
                </div>
              ) : (
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    isBroadcast ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {getIconForType(n.type)}
                </div>
              )}

              {/* CONTENT */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    {isBroadcast && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500 text-white">
                        Officiel
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                {n.senderName && (
                  <span className="text-[10px] text-slate-400 mt-1.5 block">
                    Par {n.senderName}
                  </span>
                )}
              </div>

              {/* UNREAD DOT */}
              {!n.read && (
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0 mt-1.5"></span>
              )}
            </div>
          );
        })}

        {filteredNotifications.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            <Bell className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-xs font-medium">Aucune notification dans cette vue.</p>
          </div>
        )}
      </div>

    </div>
  );
}
