import React, { useState, useRef } from 'react';
import {
  Image as ImageIcon,
  Video,
  Palette,
  Tag,
  X,
  Send,
  Sparkles,
  AlertCircle,
  Globe,
  Users,
  Lock,
  Megaphone,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createPublication,
  compressImageFile,
  readMediaFileAsDataUrl,
  createAnnouncement,
} from '../../firebase/firestoreService';
import { RoleBadge } from '../common/RoleBadge';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated?: () => void;
}

export function CreatePostModal({ isOpen, onClose, onPostCreated }: CreatePostModalProps) {
  const { userProfile, isAdmin } = useAuth();
  const [content, setContent] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'only_me'>('public');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video'>('none');
  const [selectedGradient, setSelectedGradient] = useState<string | null>(null);
  const [showGradientPicker, setShowGradientPicker] = useState(false);
  const [showTagInput, setShowTagInput] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>(['AgoraLink']);
  const [isOfficialAnnouncement, setIsOfficialAnnouncement] = useState(false);
  const [announcementPriority, setAnnouncementPriority] = useState<'info' | 'nouveaute' | 'urgent'>('info');

  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const gradients = [
    { label: 'Océan', class: 'from-blue-600 via-indigo-600 to-purple-700' },
    { label: 'Coucher de soleil', class: 'from-amber-500 via-rose-600 to-indigo-700' },
    { label: 'Flamme', class: 'from-rose-600 via-orange-500 to-amber-500' },
    { label: 'Émeraude', class: 'from-emerald-600 via-teal-700 to-blue-800' },
    { label: 'Nébuleuse', class: 'from-purple-700 via-pink-600 to-blue-600' },
    { label: 'Nuit Noire', class: 'from-slate-900 via-indigo-950 to-slate-900' },
  ];

  const presetImages = [
    { label: 'Tech & Innovation', url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80' },
    { label: 'Paysage Kinshasa', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80' },
    { label: 'Business & Bureau', url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80' },
  ];

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setIsCompressing(true);

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageFile(file, 1080, 0.82);
        setMediaUrl(compressed);
        setMediaType('image');
        setSelectedGradient(null);
      } else if (file.type.startsWith('video/')) {
        const videoData = await readMediaFileAsDataUrl(file);
        setMediaUrl(videoData);
        setMediaType('video');
        setSelectedGradient(null);
      } else {
        setErrorMsg('Format non supporté. Choisissez une image ou une vidéo.');
      }
    } catch (err) {
      setErrorMsg('Erreur lors du chargement du fichier.');
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().replace(/^#/, '');
    if (clean && !tags.includes(clean)) {
      setTags([...tags, clean]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (t: string) => {
    setTags(tags.filter((item) => item !== t));
  };

  const handleRemoveMedia = () => {
    setMediaUrl(null);
    setMediaType('none');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !mediaUrl) {
      setErrorMsg('Veuillez écrire un texte ou ajouter une photo/vidéo.');
      return;
    }
    if (!userProfile) {
      setErrorMsg('Veuillez vous connecter pour publier.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      if (isAdmin && isOfficialAnnouncement) {
        // Enregistrer comme Annonce Officielle diffusée à tous les utilisateurs
        await createAnnouncement(userProfile, {
          title: content.trim().split('\n')[0].slice(0, 80) || 'Annonce Officielle AgoraLink',
          content: content.trim(),
          mediaUrl: mediaUrl || undefined,
          mediaType,
          priority: announcementPriority,
          pinned: true,
        });
      } else {
        // Publication normale de type Facebook
        await createPublication({
          authorId: userProfile.uid,
          authorName: userProfile.displayName,
          authorPhoto: userProfile.photoURL,
          authorRole: userProfile.role,
          content: content.trim(),
          mediaUrl: mediaUrl || undefined,
          mediaType,
          bgGradient: selectedGradient || undefined,
          privacy,
          tags,
        });
      }

      setContent('');
      setMediaUrl(null);
      setMediaType('none');
      setSelectedGradient(null);
      setIsOfficialAnnouncement(false);
      if (onPostCreated) onPostCreated();
      onClose();
    } catch (err: any) {
      console.error('Error creating post:', err);
      setErrorMsg('Erreur lors de la publication. Veuillez réessayer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-6 my-auto">
        
        {/* HEADER FACEBOOK STYLE */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-3">
            <img
              src={userProfile?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
              alt="Auteur"
              className="w-11 h-11 rounded-full object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-slate-900">
                  {userProfile?.displayName || 'Membre AgoraLink'}
                </span>
                <RoleBadge role={userProfile?.role} size="sm" />
              </div>

              {/* PRIVACY SELECTOR */}
              <div className="flex items-center gap-1.5 mt-1">
                <select
                  value={privacy}
                  onChange={(e) => setPrivacy(e.target.value as any)}
                  className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg px-2 py-0.5 border-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition flex items-center gap-1"
                >
                  <option value="public">🌐 Public</option>
                  <option value="friends">👥 Amis</option>
                  <option value="only_me">🔒 Moi uniquement</option>
                </select>

                {isAdmin && (
                  <label className="flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isOfficialAnnouncement}
                      onChange={(e) => setIsOfficialAnnouncement(e.target.checked)}
                      className="rounded text-amber-600 focus:ring-amber-500 w-3 h-3"
                    />
                    <span>Annonce Officielle</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-3.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* TEXT INPUT WITH OPTIONAL FACEBOOK GRADIENT BACKGROUND */}
          {selectedGradient && !mediaUrl ? (
            <div
              className={`w-full aspect-[16/9] rounded-2xl bg-gradient-to-br ${selectedGradient} p-6 flex flex-col items-center justify-center text-center text-white shadow-inner relative transition-all duration-300`}
            >
              <textarea
                rows={4}
                autoFocus
                placeholder={`Quoi de neuf, ${userProfile?.displayName?.split(' ')[0] || ''} ?`}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full bg-transparent text-white placeholder-white/80 font-black text-lg md:text-xl text-center outline-none resize-none drop-shadow-sm leading-relaxed"
              />
              <span className="text-[10px] text-white/70 absolute bottom-2 right-3 font-mono">
                {content.length}/280
              </span>
            </div>
          ) : (
            <textarea
              rows={4}
              autoFocus
              placeholder={`Quoi de neuf aujourd'hui, ${userProfile?.displayName?.split(' ')[0] || ''} ?`}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full p-3.5 text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition resize-none leading-relaxed"
            />
          )}

          {/* COLOR GRADIENTS SELECTOR */}
          {showGradientPicker && !mediaUrl && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 animate-fade-in">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2">
                <span>Arrière-plans colorés Facebook</span>
                {selectedGradient && (
                  <button
                    type="button"
                    onClick={() => setSelectedGradient(null)}
                    className="text-[11px] text-blue-600 font-bold hover:underline"
                  >
                    Retirer le fond
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                <button
                  type="button"
                  onClick={() => setSelectedGradient(null)}
                  className={`w-8 h-8 rounded-full border border-slate-300 bg-white flex items-center justify-center shrink-0 ${
                    !selectedGradient ? 'ring-2 ring-blue-600 ring-offset-2' : ''
                  }`}
                  title="Fond blanc standard"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
                {gradients.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => setSelectedGradient(g.class)}
                    className={`w-8 h-8 rounded-full shrink-0 bg-gradient-to-br ${g.class} transition ${
                      selectedGradient === g.class ? 'ring-2 ring-blue-600 ring-offset-2 scale-110' : 'opacity-85 hover:opacity-100'
                    }`}
                    title={g.label}
                  />
                ))}
              </div>
            </div>
          )}

          {/* MEDIA PREVIEW IF SELECTED */}
          {mediaUrl && (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-black max-h-64 flex items-center justify-center group">
              {mediaType === 'image' ? (
                <img src={mediaUrl} alt="Aperçu publication" className="w-full max-h-64 object-contain" />
              ) : (
                <video src={mediaUrl} controls className="w-full max-h-64" />
              )}
              <button
                type="button"
                onClick={handleRemoveMedia}
                className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white transition shadow-sm"
                title="Supprimer le média"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* COMPRESSION LOADING INDICATOR */}
          {isCompressing && (
            <div className="p-3 bg-blue-50 text-blue-700 rounded-xl text-xs flex items-center justify-center gap-2">
              <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              <span>Optimisation et chargement de votre photo...</span>
            </div>
          )}

          {/* OFFICIAL ANNOUNCEMENT PRIORITY */}
          {isAdmin && isOfficialAnnouncement && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <Megaphone className="w-4 h-4 text-amber-600" />
                <span>Diffusion générale à tous les comptes AGORA LINK</span>
              </div>
              <p className="text-slate-600 text-[11px]">
                Cette annonce sera épinglée avec un badge officiel doré et distribuée durablement à tous les utilisateurs enregistrés et futurs.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-slate-700">Priorité :</span>
                {(['info', 'nouveaute', 'urgent'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAnnouncementPriority(p)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold capitalize transition ${
                      announcementPriority === p
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* HASHTAGS ROW */}
          {showTagInput && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Ajouter un hashtag (ex: Mode, RDC, Tech)..."
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-xl"
                >
                  Ajouter
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(t)}
                      className="hover:text-blue-900 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* HIDDEN FILE INPUT FOR REAL GALLERY & CAMERA PICKER */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* ADD-TO-POST FACEBOOK ACTION BAR */}
          <div className="p-3 rounded-2xl border border-slate-200 flex items-center justify-between gap-2 bg-slate-50/50">
            <span className="text-xs font-bold text-slate-700">Ajouter à votre publication</span>
            
            <div className="flex items-center gap-1 sm:gap-2">
              
              {/* PHOTO / VIDEO FROM GALLERY / PHONE */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-xl text-emerald-600 hover:bg-emerald-50 transition flex items-center gap-1.5 text-xs font-semibold"
                title="Photo ou vidéo de la galerie"
              >
                <ImageIcon className="w-5 h-5 text-emerald-500" />
                <span className="hidden sm:inline">Photo/Vidéo</span>
              </button>

              {/* BACKGROUND COLOR PALETTE */}
              <button
                type="button"
                onClick={() => setShowGradientPicker(!showGradientPicker)}
                className={`p-2 rounded-xl transition flex items-center gap-1.5 text-xs font-semibold ${
                  showGradientPicker ? 'bg-blue-100 text-blue-700' : 'text-blue-600 hover:bg-blue-50'
                }`}
                title="Couleur d'arrière-plan"
              >
                <Palette className="w-5 h-5 text-blue-500" />
                <span className="hidden sm:inline">Fond coloré</span>
              </button>

              {/* TAGS */}
              <button
                type="button"
                onClick={() => setShowTagInput(!showTagInput)}
                className={`p-2 rounded-xl transition ${
                  showTagInput ? 'bg-amber-100 text-amber-700' : 'text-amber-600 hover:bg-amber-50'
                }`}
                title="Ajouter des hashtags"
              >
                <Tag className="w-5 h-5 text-amber-500" />
              </button>

            </div>
          </div>

          {/* SUBMIT BUTTON */}
          <button
            type="submit"
            disabled={isSubmitting || (!content.trim() && !mediaUrl)}
            className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm rounded-2xl shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>{isOfficialAnnouncement ? 'Diffuser l’annonce officielle' : 'Publier sur AgoraLink'}</span>
              </>
            )}
          </button>

        </form>

      </div>
    </div>
  );
}
