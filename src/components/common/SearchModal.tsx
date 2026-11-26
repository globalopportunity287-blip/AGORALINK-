import React, { useState, useEffect } from 'react';
import { Search, X, User, Grid, ArrowRight } from 'lucide-react';
import { subscribeToUsers, subscribeToPublications } from '../../firebase/firestoreService';
import type { UserProfile, Post } from '../../firebase/types';
import { RoleBadge } from './RoleBadge';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMember?: (user: UserProfile) => void;
  onSelectPost?: (post: Post) => void;
}

export function SearchModal({
  isOpen,
  onClose,
  onSelectMember,
  onSelectPost,
}: SearchModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const unsubU = subscribeToUsers((u) => setUsers(u));
    const unsubP = subscribeToPublications((p) => setPosts(p));

    return () => {
      unsubU && unsubU();
      unsubP && unsubP();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredUsers = searchTerm.trim()
    ? users.filter(
        (u) =>
          u.displayName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (u.bio && u.bio.toLowerCase().includes(searchTerm.toLowerCase()))
      )
    : [];

  const filteredPosts = searchTerm.trim()
    ? posts.filter(
        (p) =>
          p.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.authorName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (p.tags && p.tags.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase())))
      )
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[80vh]">
        
        {/* SEARCH BAR */}
        <div className="p-4 border-b border-slate-100 flex items-center gap-3">
          <Search className="w-5 h-5 text-blue-600 shrink-0" />
          <input
            type="text"
            autoFocus
            placeholder="Rechercher des membres, publications, hashtags..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 text-sm bg-transparent border-none focus:outline-none text-slate-900"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* RESULTS */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
          {searchTerm.trim() === '' ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Tapez un mot-clé pour lancer la recherche...
            </div>
          ) : (
            <>
              {/* USERS RESULTS */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Membres ({filteredUsers.length})
                </span>
                <div className="space-y-1.5">
                  {filteredUsers.map((u) => (
                    <div
                      key={u.uid}
                      onClick={() => {
                        if (onSelectMember) onSelectMember(u);
                        onClose();
                      }}
                      className="flex items-center justify-between p-2 rounded-2xl hover:bg-slate-50 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.photoURL}
                          alt={u.displayName}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">{u.displayName}</p>
                          <RoleBadge role={u.role} size="sm" />
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-300" />
                    </div>
                  ))}
                  {filteredUsers.length === 0 && (
                    <p className="text-xs text-slate-400 py-1">Aucun membre correspondant.</p>
                  )}
                </div>
              </div>

              {/* POSTS RESULTS */}
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Publications ({filteredPosts.length})
                </span>
                <div className="space-y-2">
                  {filteredPosts.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        if (onSelectPost) onSelectPost(p);
                        onClose();
                      }}
                      className="p-3 rounded-2xl bg-slate-50 hover:bg-blue-50/50 cursor-pointer transition border border-slate-200/60"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-slate-900">{p.authorName}</span>
                        <span className="text-[10px] text-slate-400">
                          {p.likesCount} likes
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 line-clamp-2">{p.content}</p>
                    </div>
                  ))}
                  {filteredPosts.length === 0 && (
                    <p className="text-xs text-slate-400 py-1">Aucune publication trouvée.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
