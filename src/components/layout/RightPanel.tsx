import React, { useEffect, useState } from 'react';
import { TrendingUp, Users, MessageSquare, Megaphone, Sparkles } from 'lucide-react';
import { subscribeToUsers } from '../../firebase/firestoreService';
import type { UserProfile } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import { RoleBadge } from '../common/RoleBadge';

interface RightPanelProps {
  onSelectMemberForChat?: (user: UserProfile) => void;
  onFilterTag?: (tag: string) => void;
  onViewUserProfile?: (user: UserProfile) => void;
}

export function RightPanel({ onSelectMemberForChat, onFilterTag, onViewUserProfile }: RightPanelProps) {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    const unsub = subscribeToUsers((allUsers) => {
      // Filter out self, display active members
      setUsers(allUsers.filter((u) => u.uid !== userProfile?.uid).slice(0, 5));
    });
    return () => {
      if (unsub) unsub();
    };
  }, [userProfile?.uid]);

  const trendingTags = [
    { name: '#AgoraLink', posts: 142 },
    { name: '#ReelsExploration', posts: 98 },
    { name: '#TechInnovation', posts: 76 },
    { name: '#MobileFirst', posts: 54 },
    { name: '#DesignVibes', posts: 39 },
  ];

  return (
    <aside className="hidden xl:flex flex-col w-72 shrink-0 py-6 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto no-scrollbar space-y-5">
      
      {/* GLOBAL LIVE ANNOUNCEMENT BANNER */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm relative overflow-hidden">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center">
            <Megaphone className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-blue-200">
            AgoraLink Direct
          </span>
        </div>
        <p className="text-xs font-medium text-white/95 leading-snug">
          Plateforme sociale avec fil d&apos;actualité et messagerie instantanée en temps réel.
        </p>
        <div className="mt-3 flex items-center justify-between text-[10px] text-blue-200/90 pt-2 border-t border-white/10">
          <span>Version 1.0 Stable</span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            En ligne
          </span>
        </div>
      </div>

      {/* ACTIVE COMMUNITY MEMBERS */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Users className="w-4 h-4 text-blue-600" />
            <span>Membres actifs</span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Communauté</span>
        </div>

        <div className="space-y-3">
          {users.map((member) => (
            <div
              key={member.uid}
              className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-slate-50 transition"
            >
              <div
                onClick={() => onViewUserProfile && onViewUserProfile(member)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
              >
                <img
                  src={member.photoURL}
                  alt={member.displayName}
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 group-hover:ring-2 group-hover:ring-blue-500 transition"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-600 transition">
                    {member.displayName}
                  </p>
                  <RoleBadge role={member.role} size="sm" />
                </div>
              </div>

              {onSelectMemberForChat && (
                <button
                  type="button"
                  onClick={() => onSelectMemberForChat(member)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                  title="Envoyer un message"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}

          {users.length === 0 && (
            <p className="text-xs text-slate-400 py-2 text-center">
              Rejoignez le réseau pour échanger !
            </p>
          )}
        </div>
      </div>

      {/* TRENDING TOPICS */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 mb-3">
          <TrendingUp className="w-4 h-4 text-indigo-600" />
          <span>Tendances actuelles</span>
        </div>

        <div className="space-y-2">
          {trendingTags.map((tag) => (
            <div
              key={tag.name}
              onClick={() => onFilterTag && onFilterTag(tag.name.replace('#', ''))}
              className="flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-slate-50 cursor-pointer transition text-xs"
            >
              <span className="font-semibold text-slate-800 hover:text-blue-600 transition">
                {tag.name}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {tag.posts} posts
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* QUIET FOOTER */}
      <div className="px-2 text-[11px] text-slate-400 leading-relaxed">
        <p>© 2026 AgoraLink. Tous droits réservés.</p>
        <p className="mt-0.5">PostgreSQL · WebSocket · Vercel Blob</p>
      </div>

    </aside>
  );
}
