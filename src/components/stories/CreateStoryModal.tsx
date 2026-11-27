import React, { useState, useRef } from 'react';
import { Sparkles, Image as ImageIcon, Type, Video, X, Send, AlertCircle, Palette } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createStory, compressImageFile, readMediaFileAsDataUrl } from '../../firebase/firestoreService';

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated?: () => void;
}

export function CreateStoryModal({ isOpen, onClose, onStoryCreated }: CreateStoryModalProps) {
  const { userProfile } = useAuth();
  const [storyType, setStoryType] = useState<'text' | 'image' | 'video'>('text');
  const [content, setContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [selectedGradient, setSelectedGradient] = useState('from-blue-600 via-indigo-600 to-purple-700');
  const [textStyle, setTextStyle] = useState<'bold' | 'serif' | 'clean'>('bold');
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const gradients = [
    { label: 'Océan', class: 'from-blue-600 via-indigo-600 to-purple-700' },
    { label: 'Coucher de soleil', class: 'from-amber-500 via-rose-600 to-indigo-700' },
    { label: 'Émeraude', class: 'from-emerald-600 via-teal-700 to-blue-800' },
    { label: 'Flamme', class: 'from-rose-500 via-orange-600 to-amber-600' },
    { label: 'Nébuleuse', class: 'from-purple-700 via-pink-600 to-blue-600' },
    { label: 'Nuit', class: 'from-slate-900 via-indigo-950 to-slate-900' },
  ];

  const presetStoryImages = [
    'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
  ];

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setIsCompressing(true);

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageFile(file, 1080, 0.85);
        setMediaUrl(compressed);
        setStoryType('image');
      } else if (file.type.startsWith('video/')) {
        const videoData = await readMediaFileAsDataUrl(file);
        setMediaUrl(videoData);
        setStoryType('video');
      } else {
        setErrorMsg('Veuillez sélectionner un fichier image ou vidéo.');
      }
    } catch (err) {
      setErrorMsg('Erreur lors du traitement du fichier média.');
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (storyType === 'text' && !content.trim()) {
      setErrorMsg('Veuillez écrire un texte pour votre story.');
      return;
    }
    if ((storyType === 'image' || storyType === 'video') && !mediaUrl) {
      setErrorMsg('Veuillez charger une photo ou une vidéo.');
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
        mediaUrl: mediaUrl || undefined,
        gradient: selectedGradient,
        viewsCount: 0,
        viewers: [],
      });

      setContent('');
      setMediaUrl(null);
      if (onStoryCreated) onStoryCreated();
      onClose();
    } catch (err) {
      setErrorMsg('Erreur lors de la publication de la story.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-6 my-auto">
        
        {/* HEADER */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Créer une Story Facebook</h3>
              <span className="text-[10px] text-slate-400">Visible pendant 24 heures par vos amis</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* FORMAT SELECTOR */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-2xl mb-4">
          <button
            type="button"
            onClick={() => {
              setStoryType('text');
              setMediaUrl(null);
            }}
            className={`py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition ${
              storyType === 'text' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Texte</span>
          </button>
          
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition ${
              storyType === 'image' && mediaUrl ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Galerie</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fileInputRef.current?.click();
            }}
            className={`py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition ${
              storyType === 'video' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Vidéo</span>
          </button>
        </div>

        {/* HIDDEN FILE INPUT */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFileSelect}
          className="hidden"
        />

        {errorMsg && (
          <div className="mb-3.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isCompressing && (
          <div className="mb-3.5 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <span>Chargement et compression de votre photo depuis la galerie...</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          {storyType === 'text' && (
            <>
              {/* LIVE PREVIEW CONTAINER */}
              <div
                className={`w-full aspect-[9/14] rounded-2xl bg-gradient-to-br ${selectedGradient} p-6 flex flex-col items-center justify-center text-center text-white shadow-inner relative overflow-hidden transition-all duration-300`}
              >
                <p className={`text-xl leading-relaxed max-w-xs break-words drop-shadow-md ${
                  textStyle === 'bold' ? 'font-black' : textStyle === 'serif' ? 'font-serif italic font-bold' : 'font-medium tracking-wide'
                }`}>
                  {content || 'Tapez votre texte ici...'}
                </p>
                <div className="absolute bottom-3 text-[10px] text-white/70">
                  {content.length}/250
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Texte de votre story
                </label>
                <textarea
                  rows={2}
                  maxLength={250}
                  placeholder="Partagez un moment, une humeur ou une citation..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* GRADIENTS PICKER */}
              <div>
                <span className="text-[11px] font-semibold text-slate-600 block mb-1.5">
                  Arrière-plan dégradé :
                </span>
                <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                  {gradients.map((g) => (
                    <button
                      key={g.label}
                      type="button"
                      onClick={() => setSelectedGradient(g.class)}
                      className={`w-8 h-8 rounded-full shrink-0 bg-gradient-to-br ${g.class} transition ${
                        selectedGradient === g.class ? 'ring-2 ring-blue-600 ring-offset-2 scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                      title={g.label}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {(storyType === 'image' || storyType === 'video') && (
            <>
              {mediaUrl ? (
                <div className="w-full aspect-[9/14] rounded-2xl overflow-hidden border border-slate-200 relative bg-black flex items-center justify-center">
                  {storyType === 'video' ? (
                    <video src={mediaUrl} controls autoPlay loop className="w-full h-full object-cover" />
                  ) : (
                    <img src={mediaUrl} alt="Aperçu Story" className="w-full h-full object-cover" />
                  )}
                  {content && (
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white text-center font-bold text-sm">
                      {content}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setMediaUrl(null)}
                    className="absolute top-2.5 right-2.5 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition"
                    title="Changer de média"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full aspect-[9/12] rounded-2xl border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 flex flex-col items-center justify-center cursor-pointer transition p-6 text-center"
                >
                  <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-3">
                    <ImageIcon className="w-7 h-7" />
                  </div>
                  <span className="text-sm font-bold text-slate-800">
                    Sélectionner une photo ou vidéo
                  </span>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Depuis la galerie de votre téléphone ou appareil photo
                  </p>
                </div>
              )}

              {/* OPTIONAL PRESETS */}
              {!mediaUrl && (
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                    Ou choisissez un aperçu :
                  </span>
                  <div className="flex gap-2 mt-1">
                    {presetStoryImages.map((img, idx) => (
                      <img
                        key={idx}
                        src={img}
                        alt="Preset"
                        onClick={() => {
                          setMediaUrl(img);
                          setStoryType('image');
                        }}
                        className="w-12 h-16 rounded-lg object-cover cursor-pointer border hover:border-blue-500 opacity-80 hover:opacity-100 transition"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Légende sur la story (optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Ajouter une légende..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isCompressing}
            className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-600 hover:opacity-95 text-white font-bold text-xs rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Partager dans ma Story</span>
              </>
            )}
          </button>
        </form>

      </div>
    </div>
  );
}
