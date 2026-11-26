import React from 'react';
import {
  Home,
  Users,
  Film,
  MessageCircle,
  Bell,
  Bookmark,
  User,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { RoleBadge } from '../common/RoleBadge';

interface SidebarProps {
  currentTab: string;
  onNavigateTab: (tab: string) => void;
  onOpenMfaModal: () => void;
  onOpenAuthModal: () => void;
}

export function Sidebar({
  currentTab,
  onNavigateTab,
  onOpenMfaModal,
  onOpenAuthModal,
}: SidebarProps) {
  const { userProfile, isAdmin, logout } = useAuth();
  const { unreadCount } = useNotifications();

  const navItems = [
    { id: 'Accueil', label: 'Accueil', icon: Home },
    { id: 'Amis', label: 'Amis & Suggestions', icon: Users },
    { id: 'Reels', label: 'Reels Vidéo', icon: Film },
    { id: 'Messages', label: 'Discussions', icon: MessageCircle },
    { id: 'Notifs', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'Favoris', label: 'Mes Favoris', icon: Bookmark },
    { id: 'Profil', label: 'Mon Profil', icon: User },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 py-6 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto no-scrollbar">
      {/* USER QUICK CARD */}
      {userProfile ? (
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs mb-5">
          <div className="flex items-center gap-3">
            <img
              src={userProfile.photoURL}
              alt={userProfile.displayName}
              className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-xs"
              referrerPolicy="no-referrer"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-slate-900 truncate">
                  {userProfile.displayName}
                </span>
              </div>
              <div className="mt-0.5">
                <RoleBadge role={userProfile.role} size="sm" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 pt-3 mt-3 border-t border-slate-100 text-center">
            <div>
              <p className="text-xs font-bold text-slate-800">{userProfile.postsCount}</p>
              <p className="text-[10px] text-slate-400">Posts</p>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">{userProfile.followersCount}</p>
              <p className="text-[10px] text-slate-400">Abonnés</p>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">{userProfile.reelsCount}</p>
              <p className="text-[10px] text-slate-400">Reels</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 text-center mb-5">
          <h4 className="text-xs font-bold text-slate-900 mb-1">Rejoignez AgoraLink</h4>
          <p className="text-[11px] text-slate-600 mb-3">
            Connectez-vous pour liker, commenter et publier des Reels.
          </p>
          <button
            onClick={onOpenAuthModal}
            className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition shadow-xs"
          >
            Se connecter
          </button>
        </div>
      )}

      {/* NAVIGATION ITEMS */}
      <nav className="space-y-1 flex-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigateTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-xs transition ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge && item.badge > 0 ? (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-white text-blue-600' : 'bg-rose-500 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}

        {/* ADMIN PANEL LINK (SHOWN ONLY IF ADMIN) */}
        {isAdmin && (
          <div className="pt-3">
            <button
              onClick={() => onNavigateTab('Admin')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition border ${
                currentTab === 'Admin'
                  ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                  : 'bg-amber-50/80 text-amber-900 border-amber-200/80 hover:bg-amber-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>Panneau Admin</span>
              </div>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-200/80 text-amber-900 font-semibold">
                Gestion
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* BOTTOM UTILITY SHORTCUTS */}
      {userProfile && (
        <div className="pt-4 border-t border-slate-200/80 space-y-1">
          <button
            onClick={onOpenMfaModal}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Sécurité MFA SMS</span>
            {userProfile.mfaEnabled && (
              <span className="ml-auto text-[10px] text-emerald-600 font-semibold">Actif</span>
            )}
          </button>

          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-xl transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Déconnexion</span>
          </button>
        </div>
      )}
    </aside>
  );
}
