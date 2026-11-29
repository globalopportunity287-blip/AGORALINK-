import React, { useState, useEffect, useRef } from 'react';
import { Camera, Image as ImageIcon, X, Save, AlertCircle, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { uploadMediaFile } from '../../firebase/firestoreService';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function EditProfileModal({ isOpen, onClose }: EditProfileModalProps) {
  const { userProfile, updateCurrentProfile } = useAuth();
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [city, setCity] = useState(userProfile?.city || '');
  const [profession, setProfession] = useState(userProfile?.profession || '');
  const [photoURL, setPhotoURL] = useState(userProfile?.photoURL || '');
  const [coverURL, setCoverURL] = useState(userProfile?.coverURL || '');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen && userProfile) {
      setDisplayName(userProfile.displayName || '');
      setBio(userProfile.bio || '');
      setCity(userProfile.city || '');
      setProfession(userProfile.profession || '');
      setPhotoURL(userProfile.photoURL || '');
      setCoverURL(userProfile.coverURL || '');
      setErrorMsg(null);
    }
  }, [isOpen, userProfile]);

  if (!isOpen) return null;

  const avatarPresets = [
    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80',
    'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=256&q=80',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
    '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
  ];

  const coverPresets = [
    'https://images.unsplash.com/photo-1707343843437-caacff5cfa74?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
  ];

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Veuillez sélectionner une image valide (JPG, PNG, WebP ou GIF).');
      e.target.value = '';
      return;
    }

    setErrorMsg(null);
    if (target === 'avatar') setIsUploadingAvatar(true);
    else setIsUploadingCover(true);

    try {
      const uploaded = await uploadMediaFile(file);
      if (target === 'avatar') {
        setPhotoURL(uploaded.url);
      } else {
        setCoverURL(uploaded.url);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors du téléversement de l'image.");
    } finally {
      if (target === 'avatar') setIsUploadingAvatar(false);
      else setIsUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg('Le nom complet est obligatoire.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await updateCurrentProfile({
        displayName: displayName.trim(),
        bio: bio.trim(),
        city: city.trim() || undefined,
        profession: profession.trim() || undefined,
        photoURL: photoURL.trim() || undefined,
        coverURL: coverURL.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la mise à jour du profil.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="text-sm font-bold text-slate-900">Modifier mon profil</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nom complet
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Profession
              </label>
              <input
                type="text"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                placeholder="Ex: Designer UI"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ville
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex: Kinshasa"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Biographie
            </label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-none"
              placeholder="Décrivez-vous en quelques mots..."
            />
          </div>

          {/* PHOTO DE PROFIL */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Photo de profil
              </label>
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold flex items-center gap-1 transition disabled:opacity-50"
              >
                {isUploadingAvatar ? (
                  <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Camera className="w-3 h-3" />
                )}
                <span>{isUploadingAvatar ? 'Envoi...' : 'Importer une photo'}</span>
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => handleImageUpload(e, 'avatar')}
                className="hidden"
              />
            </div>

            <div className="flex items-center gap-3">
              {photoURL && (
                <img
                  src={photoURL}
                  alt="Aperçu avatar"
                  className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
              )}
              <input
                type="text"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                placeholder="https://... ou /uploads/..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono"
              />
            </div>

            <div className="flex items-center gap-2 mt-2">
              <span className="text-[10px] text-slate-400 font-medium">Avatars suggérés :</span>
              <div className="flex gap-1.5">
                {avatarPresets.map((a, idx) => (
                  <img
                    key={idx}
                    src={a}
                    alt="Preset"
                    onClick={() => setPhotoURL(a)}
                    className={`w-7 h-7 rounded-full object-cover cursor-pointer border-2 transition ${
                      photoURL === a ? 'border-blue-600 ring-2 ring-blue-500/30' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* PHOTO DE COUVERTURE */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Photo de couverture
              </label>
              <button
                type="button"
                disabled={isUploadingCover}
                onClick={() => coverInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 transition disabled:opacity-50"
              >
                {isUploadingCover ? (
                  <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                <span>{isUploadingCover ? 'Envoi...' : 'Importer une bannière'}</span>
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => handleImageUpload(e, 'cover')}
                className="hidden"
              />
            </div>

            {coverURL && (
              <div className="mb-2 rounded-xl overflow-hidden h-20 border border-slate-200 bg-slate-100">
                <img src={coverURL} alt="Aperçu couverture" className="w-full h-full object-cover" />
              </div>
            )}

            <input
              type="text"
              value={coverURL}
              onChange={(e) => setCoverURL(e.target.value)}
              placeholder="https://... ou /uploads/..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono"
            />
            <div className="flex items-center gap-2 mt-2">
              <span className="text-[10px] text-slate-400 font-medium">Couvertures suggérées :</span>
              <div className="flex gap-1.5">
                {coverPresets.map((c, idx) => (
                  <img
                    key={idx}
                    src={c}
                    alt="Preset"
                    onClick={() => setCoverURL(c)}
                    className={`w-10 h-6 rounded-md object-cover cursor-pointer border-2 transition ${
                      coverURL === c ? 'border-blue-600' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isUploadingAvatar || isUploadingCover}
            className="w-full mt-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? 'Enregistrement...' : 'Enregistrer les modifications'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

