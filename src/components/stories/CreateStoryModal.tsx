import React, { useState } from 'react';
import { Sparkles, Image, Type, X, Send, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createStory } from '../../firebase/firestoreService';

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated?: () => void;
}

export function CreateStoryModal({ isOpen, onClose, onStoryCreated }: CreateStoryModalProps) {
  const { userProfile } = useAuth();
  const [storyType, setStoryType] = useState<'text' | 'image'>('text');
  const [content, setContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [selectedGradient, setSelectedGradient] = useState('from-blue-600 via-indigo-600 to-purple-700');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const gradients = [
    { label: 'Océan', class: 'from-blue-600 via-indigo-600 to-purple-700' },
    { label: 'Coucher de soleil', class: 'from-amber-500 via-rose-600 to-indigo-700' },
    { label: 'Émeraude', class: 'from-emerald-600 via-teal-700 to-blue-800' },
    { label: 'Flamme', class: 'from-rose-500 via-orange-600 to-amber-600' },
    { label: 'Nuit', class: 'from-slate-900 via-indigo-950 to-slate-900' },
  ];

  const presetStoryImages = [
    'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (storyType === 'text' && !content.trim()) {
      setErrorMsg('Veuillez écrire un texte pour votre story.');
      return;
    }
    if (storyType === 'image' && !mediaUrl.trim()) {
      setErrorMsg('Veuillez renseigner le lien de l’image.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await createStory({
        authorId: userProfile.uid,
        authorName: userProfile.displayName,
        authorPhoto: userProfile.photoURL,
        type: storyType,
        content: content.trim() || undefined,
        mediaUrl: storyType === 'image' ? mediaUrl.trim() : undefined,
        gradient: selectedGradient,
      });

      setContent('');
      setMediaUrl('');
      if (onStoryCreated) onStoryCreated();
      onClose();
    } catch (err) {
      setErrorMsg('Erreur lors de la création de la story.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 overflow-hidden">
        
        {/* HEADER */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Créer une Story (24h)</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* FORMAT SELECTOR */}
        <div className="flex items-center p-1 bg-slate-100 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => setStoryType('text')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
              storyType === 'text' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Story Texte & Dégradé</span>
          </button>
          <button
            type="button"
            onClick={() => setStoryType('image')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
              storyType === 'image' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Image className="w-3.5 h-3.5" />
            <span>Story Photo / Image</span>
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          {storyType === 'text' ? (
            <>
              {/* LIVE PREVIEW CONTAINER */}
              <div
                className={`w-full aspect-[4/5] rounded-2xl bg-gradient-to-br ${selectedGradient} p-6 flex items-center justify-center text-center text-white shadow-inner relative overflow-hidden`}
              >
                <p className="text-base font-bold leading-relaxed max-w-xs break-words">
                  {content || 'Tapez votre texte ici...'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Texte de votre story
                </label>
                <textarea
                  rows={2}
                  maxLength={250}
                  placeholder="Partagez un moment, une citation ou une humeur..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* GRADIENTS PICKER */}
              <div>
                <span className="text-[11px] font-semibold text-slate-600 block mb-1.5">
                  Choisir un dégradé de fond :
                </span>
                <div className="flex gap-2">
                  {gradients.map((g) => (
                    <button
                      key={g.label}
                      type="button"
                      onClick={() => setSelectedGradient(g.class)}
                      className={`w-8 h-8 rounded-full bg-gradient-to-br ${g.class} transition ${
                        selectedGradient === g.class ? 'ring-2 ring-blue-600 ring-offset-2 scale-110' : 'opacity-80'
                      }`}
                      title={g.label}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lien de l'image (URL)
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://..."
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono"
                />
              </div>

              {/* PRESETS */}
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                  Suggestions d'images :
                </span>
                <div className="flex gap-2 mt-1">
                  {presetStoryImages.map((img, idx) => (
                    <img
                      key={idx}
                      src={img}
                      alt="Preset"
                      onClick={() => setMediaUrl(img)}
                      className={`w-12 h-16 rounded-lg object-cover cursor-pointer border-2 transition ${
                        mediaUrl === img ? 'border-blue-600' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Légende (optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Ajouter une légende..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {mediaUrl && (
                <div className="w-full aspect-[4/5] rounded-2xl overflow-hidden border border-slate-200 relative bg-black">
                  <img src={mediaUrl} alt="Aperçu Story" className="w-full h-full object-cover" />
                  {content && (
                    <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent text-white text-xs font-medium">
                      {content}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-600 hover:opacity-95 text-white font-semibold text-xs rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSubmitting ? 'Publication...' : 'Partager dans ma Story'}
          </button>
        </form>

      </div>
    </div>
  );
}
