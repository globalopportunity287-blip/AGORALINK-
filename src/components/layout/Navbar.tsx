import {
  Search,
  MessageCircle,
  Bell,
  Volume2,
  VolumeX,
  Plus,
  ShieldCheck,
  User,
  LogIn,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { RoleBadge } from '../common/RoleBadge';

interface NavbarProps {
  currentTab: string;
  onNavigateTab: (tab: string) => void;
  onOpenCreateModal: () => void;
  onOpenSearchModal: () => void;
  onOpenAuthModal: () => void;
}

export function Navbar({
  currentTab,
  onNavigateTab,
  onOpenCreateModal,
  onOpenSearchModal,
  onOpenAuthModal,
}: NavbarProps) {
  const { userProfile, isAdmin } = useAuth();
  const { unreadCount, soundEnabled, toggleSound } = useNotifications();

  return (
    <header className="sticky top-0 z-40 w-full bg-white/90 backdrop-blur-md border-b border-slate-200/80 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        
        {/* LOGO & BRAND */}
        <div
          onClick={() => onNavigateTab('Accueil')}
          className="flex items-center gap-2.5 cursor-pointer group shrink-0"
        >
          <div className="relative">
            <img
              src="/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp"
              alt="AgoraLink Logo"
              className="w-9 h-9 md:w-10 md:h-10 object-contain rounded-xl drop-shadow-xs group-hover:scale-105 transition-transform"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-lg md:text-xl font-black tracking-tight text-slate-900 group-hover:text-blue-600 transition-colors">
              Agora<span className="text-blue-600">Link</span>
            </span>
            <span className="hidden sm:inline-block text-[10px] text-slate-400 font-medium -mt-1 tracking-wider uppercase">
              Réseau Connecté
            </span>
          </div>
        </div>

        {/* SEARCH BAR (CLICK OPENS SEARCH MODAL) */}
        <div className="flex-1 max-w-md mx-2">
          <button
            type="button"
            onClick={onOpenSearchModal}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-slate-500 bg-slate-100/80 hover:bg-slate-100 hover:text-slate-800 rounded-full border border-transparent hover:border-slate-300/80 transition"
          >
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="truncate text-left">Rechercher des membres ou publications...</span>
            <span className="hidden md:inline-block ml-auto text-[10px] bg-white text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 font-mono">
              Ctrl+K
            </span>
          </button>
        </div>

        {/* RIGHT ZONE: ACTIONS & USER PROFILE */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          
          {/* SOUND CHIME TOGGLE */}
          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Sonnerie notifications activée' : 'Sonnerie désactivée'}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-full transition"
            aria-label="Toggle sound"
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-blue-600" />
            ) : (
              <VolumeX className="w-5 h-5 text-slate-400" />
            )}
          </button>

          {/* DESKTOP NEW PUBLICATION CTA */}
          <button
            onClick={onOpenCreateModal}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-semibold rounded-full shadow-xs shadow-blue-500/20 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Publier</span>
          </button>

          {/* AMIS SHORTCUT */}
          <button
            onClick={() => onNavigateTab('Amis')}
            className={`relative p-2 rounded-full transition ${
              currentTab === 'Amis'
                ? 'text-blue-600 bg-blue-50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="Amis & Suggestions"
          >
            <Users className="w-5 h-5" />
          </button>

          {/* MESSAGES SHORTCUT */}
          <button
            onClick={() => onNavigateTab('Messages')}
            className={`relative p-2 rounded-full transition ${
              currentTab === 'Messages'
                ? 'text-blue-600 bg-blue-50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="Messagerie"
          >
            <MessageCircle className="w-5 h-5" />
          </button>

          {/* NOTIFICATIONS SHORTCUT */}
          <button
            onClick={() => onNavigateTab('Notifs')}
            className={`relative p-2 rounded-full transition ${
              currentTab === 'Notifs'
                ? 'text-blue-600 bg-blue-50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white animate-pulse">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* USER PROFILE AVATAR OR LOGIN BUTTON */}
          {userProfile ? (
            <div
              onClick={() => onNavigateTab('Profil')}
              className="flex items-center gap-2 pl-1 cursor-pointer group"
            >
              <div className="relative">
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-xs group-hover:ring-2 group-hover:ring-blue-500 transition"
                  referrerPolicy="no-referrer"
                />
                {isAdmin && (
                  <span
                    className="absolute -bottom-1 -right-1 w-4 h-4 bg-amber-400 text-white rounded-full flex items-center justify-center text-[9px] shadow-xs"
                    title="Admin"
                  >
                    ★
                  </span>
                )}
              </div>
              <div className="hidden lg:flex flex-col text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 truncate max-w-[110px]">
                    {userProfile.displayName}
                  </span>
                  <RoleBadge role={userProfile.role} size="sm" />
                </div>
                <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
                  {userProfile.email}
                </span>
              </div>
            </div>
          ) : (
            <button
              onClick={onOpenAuthModal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-full shadow-xs transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Connexion</span>
            </button>
          )}

        </div>
      </div>
    </header>
  );
}
