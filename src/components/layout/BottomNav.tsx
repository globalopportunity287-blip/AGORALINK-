import React from 'react';
import { Home, Users, Film, MessageCircle, Bell, User, Plus } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';

interface BottomNavProps {
  currentTab: string;
  onNavigateTab: (tab: string) => void;
  onOpenCreateMenu: () => void;
}

export function BottomNav({
  currentTab,
  onNavigateTab,
  onOpenCreateMenu,
}: BottomNavProps) {
  const { unreadCount } = useNotifications();
  const { userProfile } = useAuth();

  return (
    <>
      {/* FLOATING ACTION BUTTON "+" FOR MOBILE */}
      <button
        type="button"
        onClick={onOpenCreateMenu}
        className="md:hidden fixed bottom-20 right-4 z-40 w-13 h-13 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-600 to-blue-500 text-white shadow-xl shadow-blue-500/40 flex items-center justify-center active:scale-90 transition-transform border-2 border-white"
        aria-label="Créer une publication ou un reel"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* FIXED BOTTOM NAVIGATION BAR */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 pb-safe shadow-lg">
        <div className="grid grid-cols-6 items-center h-16 max-w-lg mx-auto px-1">
          
          {/* TAB 1: ACCUEIL */}
          <button
            type="button"
            onClick={() => onNavigateTab('Accueil')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              currentTab === 'Accueil' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Home className={`w-5 h-5 ${currentTab === 'Accueil' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className={`text-[10px] mt-0.5 font-medium ${currentTab === 'Accueil' ? 'font-bold' : ''}`}>
              Accueil
            </span>
          </button>

          {/* TAB 2: AMIS */}
          <button
            type="button"
            onClick={() => onNavigateTab('Amis')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              currentTab === 'Amis' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className={`w-5 h-5 ${currentTab === 'Amis' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className={`text-[10px] mt-0.5 font-medium ${currentTab === 'Amis' ? 'font-bold' : ''}`}>
              Amis
            </span>
          </button>

          {/* TAB 3: REELS */}
          <button
            type="button"
            onClick={() => onNavigateTab('Reels')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              currentTab === 'Reels' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Film className={`w-5 h-5 ${currentTab === 'Reels' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className={`text-[10px] mt-0.5 font-medium ${currentTab === 'Reels' ? 'font-bold' : ''}`}>
              Reels
            </span>
          </button>

          {/* TAB 4: MESSAGES */}
          <button
            type="button"
            onClick={() => onNavigateTab('Messages')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              currentTab === 'Messages' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <MessageCircle className={`w-5 h-5 ${currentTab === 'Messages' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className={`text-[10px] mt-0.5 font-medium ${currentTab === 'Messages' ? 'font-bold' : ''}`}>
              Messages
            </span>
          </button>

          {/* TAB 5: NOTIFS */}
          <button
            type="button"
            onClick={() => onNavigateTab('Notifs')}
            className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              currentTab === 'Notifs' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <div className="relative">
              <Bell className={`w-5 h-5 ${currentTab === 'Notifs' ? 'stroke-[2.5]' : 'stroke-2'}`} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[15px] h-[15px] px-0.5 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center border border-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </div>
            <span className={`text-[10px] mt-0.5 font-medium ${currentTab === 'Notifs' ? 'font-bold' : ''}`}>
              Notifs
            </span>
          </button>

          {/* TAB 6: PROFIL */}
          <button
            type="button"
            onClick={() => onNavigateTab('Profil')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              currentTab === 'Profil' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {userProfile?.photoURL ? (
              <img
                src={userProfile.photoURL}
                alt="Profil"
                className={`w-5 h-5 rounded-full object-cover border ${
                  currentTab === 'Profil' ? 'border-blue-600 ring-2 ring-blue-500/30' : 'border-slate-300'
                }`}
                referrerPolicy="no-referrer"
              />
            ) : (
              <User className={`w-5 h-5 ${currentTab === 'Profil' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            )}
            <span className={`text-[10px] mt-0.5 font-medium ${currentTab === 'Profil' ? 'font-bold' : ''}`}>
              Profil
            </span>
          </button>

        </div>
      </nav>
    </>
  );
}
