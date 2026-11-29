import React, { useState, useRef } from 'react';
import { Film, Music, X, AlertCircle, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createReel, uploadMediaFile } from '../../firebase/firestoreService';

interface CreateReelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReelCreated?: () => void;
}

export function CreateReelModal({ isOpen, onClose, onReelCreated }: CreateReelModalProps) {
  const { userProfile } = useAuth();
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [soundTitle, setSoundTitle] = useState('AgoraLink Original Soundtrack');
  const [videoUrl, setVideoUrl] = useState(
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
  );
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const sampleVideos = [
    { label: 'Océan & Vagues', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4' },
    { label: 'Urbain & Nuit', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4' },
    { label: 'Désert & Exploration', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4' },
    { label: 'Nature Sauvage', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4' },
  ];

  const handleVideoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setErrorMsg('Veuillez choisir une vidéo valide (MP4, WebM ou MOV).');
      e.target.value = '';
      return;
    }

    setErrorMsg(null);
    setIsUploadingVideo(true);
    try {
      const uploaded = await uploadMediaFile(file);
      setVideoUrl(uploaded.url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors du téléversement de la vidéo.');
    } finally {
      setIsUploadingVideo(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !videoUrl.trim()) {
      setErrorMsg('Veuillez renseigner un titre et une vidéo.');
      return;
    }
    if (!userProfile) {
      setErrorMsg('Veuillez vous connecter pour publier un Reel.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await createReel({
        authorId: userProfile.uid,
        authorName: userProfile.displayName,
        authorPhoto: userProfile.photoURL,
        authorRole: userProfile.role,
        videoUrl: videoUrl.trim(),
        title: title.trim(),
        caption: caption.trim() || undefined,
        soundTitle: soundTitle.trim() || 'Musique originale',
      });

      setTitle('');
      setCaption('');
      if (onReelCreated) onReelCreated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la publication du Reel.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Nouveau Reel Vidéo</h3>
              <p className="text-[11px] text-slate-500">Partagez une vidéo verticale avec le réseau</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Titre du Reel
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Coucher de soleil magique sur l'océan 🌅"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Vidéo (Téléverser ou lien MP4 / WebM)
              </label>
              <button
                type="button"
                disabled={isUploadingVideo}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold flex items-center gap-1 transition disabled:opacity-50"
              >
                {isUploadingVideo ? (
                  <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                <span>{isUploadingVideo ? 'Téléversement...' : 'Importer une vidéo'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={handleVideoFileSelect}
                className="hidden"
              />
            </div>

            <input
              type="text"
              required
              placeholder="https://... ou /uploads/..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono"
            />

            {videoUrl && (
              <div className="mt-2 rounded-xl overflow-hidden bg-black max-h-36 border border-slate-200">
                <video src={videoUrl} controls playsInline className="w-full max-h-36 object-contain" />
              </div>
            )}

            <div className="mt-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                Exemples vidéo prêts à l'emploi :
              </span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {sampleVideos.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setVideoUrl(s.url)}
                    className={`px-2 py-1 text-[11px] rounded-lg border transition ${
                      videoUrl === s.url
                        ? 'bg-rose-50 border-rose-300 text-rose-700 font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description / Légende
            </label>
            <textarea
              rows={2}
              placeholder="Ajoutez une légende ou des mots-clés..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Titre de la bande-son
            </label>
            <div className="relative">
              <Music className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Ex: Chill Waves - Synth Edition"
                value={soundTitle}
                onChange={(e) => setSoundTitle(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isUploadingVideo}
            className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-rose-500 to-indigo-600 hover:from-rose-600 hover:to-indigo-700 text-white font-semibold text-xs rounded-xl shadow-md shadow-rose-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            {isSubmitting ? 'Publication...' : 'Publier le Reel'}
          </button>
        </form>
      </div>
    </div>
  );
}

