import React, { useState } from 'react';
import { Share2, X, Send, Globe, Check } from 'lucide-react';
import type { Post } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import { sharePostToFeed } from '../../firebase/firestoreService';
import { RoleBadge } from '../common/RoleBadge';

interface SharePostModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onPostShared?: () => void;
}

export function SharePostModal({ post, isOpen, onClose, onPostShared }: SharePostModalProps) {
  const { userProfile } = useAuth();
  const [caption, setCaption] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!isOpen || !post) return null;

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    setIsSubmitting(true);
    try {
      await sharePostToFeed(userProfile, post, caption);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        setCaption('');
        if (onPostShared) onPostShared();
        onClose();
      }, 1200);
    } catch (err) {
      console.error('Error sharing post:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 overflow-hidden">
        
        {/* HEADER */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Share2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Partager la publication</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {success ? (
          <div className="py-8 text-center space-y-2 animate-fade-in">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <Check className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-900">Partagé sur votre fil AgoraLink !</p>
          </div>
        ) : (
          <form onSubmit={handleShare} className="space-y-4">
            
            {/* USER INFO */}
            <div className="flex items-center gap-3">
              <img
                src={userProfile?.photoURL}
                alt={userProfile?.displayName}
                className="w-10 h-10 rounded-full object-cover border border-slate-200"
                referrerPolicy="no-referrer"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  {userProfile?.displayName}
                </span>
                <span className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Globe className="w-3 h-3 text-slate-400" />
                  Public · Sur votre profil
                </span>
              </div>
            </div>

            {/* OPTIONAL CAPTION */}
            <textarea
              rows={3}
              placeholder="Que voulez-vous dire à propos de cette publication ?"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-none"
            />

            {/* ORIGINAL POST EMBED PREVIEW */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <img
                  src={post.authorPhoto}
                  alt={post.authorName}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-900 truncate">{post.authorName}</span>
                    <RoleBadge role={post.authorRole} size="sm" />
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Auteur original · AgoraLink
                  </span>
                </div>
              </div>

              <p className="text-slate-700 line-clamp-3 leading-relaxed">{post.content}</p>

              {post.mediaUrl && (
                <div className="rounded-xl overflow-hidden max-h-36 border border-slate-200 mt-2 bg-black">
                  {post.mediaType === 'video' ? (
                    <video
                      src={post.mediaUrl}
                      controls
                      playsInline
                      className="w-full max-h-36"
                    />
                  ) : (
                    <img
                      src={post.mediaUrl}
                      alt="Média original"
                      className="w-full h-36 object-cover"
                    />
                  )}
                </div>
              )}
            </div>

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-xs rounded-xl shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Publication en cours...</span>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>Partager maintenant (Public)</span>
                </>
              )}
            </button>
          </form>
        )}

      </div>
    </div>
  );
}
