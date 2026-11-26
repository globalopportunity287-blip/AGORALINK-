import React from 'react';
import { Bell, X, ShieldAlert, Sparkles, MessageCircle, Heart } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';

interface NotificationBannerProps {
  onNavigateToTab?: (tab: string) => void;
}

export function NotificationBanner({ onNavigateToTab }: NotificationBannerProps) {
  const { activeAlert, dismissAlert } = useNotifications();

  if (!activeAlert) return null;

  const isBroadcast = activeAlert.type === 'broadcast' || activeAlert.type === 'admin';

  const handleClick = () => {
    if (onNavigateToTab) {
      if (activeAlert.type === 'comment' || activeAlert.type === 'like') {
        onNavigateToTab('Accueil');
      } else {
        onNavigateToTab('Notifs');
      }
    }
    dismissAlert();
  };

  return (
    <div className="fixed top-18 left-4 right-4 z-50 flex justify-center pointer-events-none transition-all duration-300">
      <div className="pointer-events-auto max-w-md w-full bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-blue-200/80 p-3.5 flex items-start gap-3 transform animate-bounce-subtle">
        <div
          onClick={handleClick}
          className="flex-1 flex items-start gap-3 cursor-pointer"
        >
          {activeAlert.senderPhoto ? (
            <img
              src={activeAlert.senderPhoto}
              alt={activeAlert.senderName || 'Notification'}
              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                isBroadcast ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'
              }`}
            >
              {isBroadcast ? (
                <ShieldAlert className="w-5 h-5" />
              ) : activeAlert.type === 'like' ? (
                <Heart className="w-5 h-5 fill-rose-500 text-rose-500" />
              ) : activeAlert.type === 'comment' ? (
                <MessageCircle className="w-5 h-5 text-blue-500" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-xs font-bold text-slate-900 truncate">
                {activeAlert.title}
              </span>
              {isBroadcast && (
                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-amber-500 text-white">
                  Annonce
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 line-clamp-2">{activeAlert.message}</p>
            <span className="text-[10px] text-slate-400 mt-1 inline-block">À l'instant</span>
          </div>
        </div>

        <button
          onClick={dismissAlert}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 shrink-0 transition-colors"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
