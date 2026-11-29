import React, { useState, useEffect } from 'react';
import { X, Save, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { editPublication } from '../../firebase/firestoreService';
import type { Post } from '../../firebase/types';

interface EditPostModalProps {
  post: Post;
  isOpen: boolean;
  onClose: () => void;
  onPostUpdated?: () => void;
}

export function EditPostModal({ post, isOpen, onClose, onPostUpdated }: EditPostModalProps) {
  const { userProfile } = useAuth();
  const [content, setContent] = useState(post.content);
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'only_me'>(post.privacy || 'public');
  const [selectedGradient, setSelectedGradient] = useState<string | null>(post.bgGradient || null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setContent(post.content);
      setPrivacy(post.privacy || 'public');
      setSelectedGradient(post.bgGradient || null);
      setErrorMsg(null);
    }
  }, [isOpen, post.id, post.content, post.privacy, post.bgGradient]);

  if (!isOpen) return null;

  const gradients = [
    { label: 'Sans fond', class: '' },
    { label: 'Ciel Indigo', class: 'from-blue-600 to-indigo-700' },
    { label: 'Coucher de soleil', class: 'from-amber-500 via-rose-600 to-indigo-700' },
    { label: 'Flamme', class: 'from-rose-600 to-orange-500' },
    { label: 'Émeraude', class: 'from-emerald-600 to-teal-700' },
    { label: 'Nébuleuse', class: 'from-purple-700 via-pink-600 to-blue-600' },
    { label: 'Sombre', class: 'from-slate-900 to-slate-800' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !post.mediaUrl) {
      setErrorMsg('Le texte de la publication ne peut pas être vide.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await editPublication(post.id, {
        content: content.trim(),
        bgGradient: selectedGradient || undefined,
        privacy,
      });

      if (onPostUpdated) onPostUpdated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la mise à jour de la publication.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 md:p-6">
        
        {/* HEADER */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-3">
            <img
              src={userProfile?.photoURL || post.authorPhoto}
              alt="Auteur"
              className="w-10 h-10 rounded-full object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
            <div>
              <span className="text-sm font-bold text-slate-900 block">
                Modifier la publication
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <select
                  value={privacy}
                  onChange={(e) => setPrivacy(e.target.value as any)}
                  className="text-[11px] font-semibold bg-slate-100 text-slate-700 rounded-lg px-2 py-0.5 border-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="public">🌐 Public</option>
                  <option value="friends">👥 Amis</option>
                  <option value="only_me">🔒 Moi uniquement</option>
                </select>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {selectedGradient ? (
            <div
              className={`w-full aspect-[16/9] rounded-2xl bg-gradient-to-br ${selectedGradient} p-6 flex items-center justify-center text-center text-white shadow-inner relative`}
            >
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full bg-transparent text-white placeholder-white/70 font-bold text-lg text-center outline-none resize-none"
                placeholder="Votre message..."
              />
            </div>
          ) : (
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full p-3.5 text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition resize-none leading-relaxed"
              placeholder="Que souhaitez-vous modifier ?"
            />
          )}

          {/* BACKGROUND GRADIENTS CHOOSER */}
          {!post.mediaUrl && (
            <div>
              <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                Changer le thème d'arrière-plan :
              </span>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                {gradients.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => setSelectedGradient(g.class ? g.class : null)}
                    className={`w-7 h-7 rounded-full shrink-0 transition ${
                      g.class ? `bg-gradient-to-br ${g.class}` : 'bg-slate-200 border border-slate-300'
                    } ${
                      (selectedGradient === g.class || (!selectedGradient && !g.class))
                        ? 'ring-2 ring-blue-600 ring-offset-2 scale-110'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    title={g.label}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Enregistrement...' : 'Enregistrer'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
