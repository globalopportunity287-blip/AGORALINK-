import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  Grid,
  Film,
  AlertTriangle,
  Megaphone,
  UserCheck,
  UserX,
  Trash2,
  CheckCircle,
  Search,
  Send,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Pin,
  Edit3,
  Image as ImageIcon,
  Video as VideoIcon,
  X,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { useAuth, ADMIN_EMAIL } from '../../context/AuthContext';
import {
  subscribeToUsers,
  subscribeToPublications,
  subscribeToReels,
  subscribeToAnnouncements,
  adminUpdateUserRole,
  adminUpdateUserStatus,
  deletePublication,
  deleteReel,
  flagPublication,
  reseedRealisticProfiles,
  createAnnouncement,
  editAnnouncement,
  deleteAnnouncement,
  uploadMediaFile,
} from '../../firebase/firestoreService';
import type { UserProfile, Post, Reel, Annonce } from '../../firebase/types';
import { RoleBadge } from '../common/RoleBadge';

interface AdminPanelProps {
  onBack: () => void;
}

export function AdminPanel({ onBack }: AdminPanelProps) {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [activeTab, setActiveTab] = useState<'stats' | 'announcements' | 'members' | 'posts' | 'reels'>('announcements');
  
  // Search filter
  const [searchMember, setSearchMember] = useState('');
  
  // Announcement form
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<'info' | 'nouveaute' | 'urgent'>('info');
  const [pinned, setPinned] = useState(true);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'none'>('none');
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  // Edit announcement modal state
  const [editingAnnonce, setEditingAnnonce] = useState<Annonce | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editPriority, setEditPriority] = useState<'info' | 'nouveaute' | 'urgent'>('info');
  const [editPinned, setEditPinned] = useState(true);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Reseed state
  const [isReseeding, setIsReseeding] = useState(false);

  const handleReseed = async () => {
    setIsReseeding(true);
    try {
      await reseedRealisticProfiles();
      setActionSuccessMessage('Les 6 profils réalistes et leurs données sociales ont été synchronisés !');
      setTimeout(() => setActionSuccessMessage(null), 5000);
    } catch (err) {
      console.error('Error reseeding realistic profiles:', err);
    } finally {
      setIsReseeding(false);
    }
  };

  // Subscribe to all collections for admin overview
  useEffect(() => {
    const unsubUsers = subscribeToUsers((allUsers) => setUsers(allUsers));
    const unsubPosts = subscribeToPublications((allPosts) => setPosts(allPosts));
    const unsubReels = subscribeToReels((allReels) => setReels(allReels));
    const unsubAnnonces = subscribeToAnnouncements((allAnnonces) => setAnnonces(allAnnonces));

    return () => {
      unsubUsers && unsubUsers();
      unsubPosts && unsubPosts();
      unsubReels && unsubReels();
      unsubAnnonces && unsubAnnonces();
    };
  }, []);

  const totalFlaggedPosts = posts.filter((p) => p.isFlagged).length;
  const totalFlaggedReels = reels.filter((r) => r.isFlagged).length;
  const totalReports = totalFlaggedPosts + totalFlaggedReels;

  // File picker handler for announcement media
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setActionErrorMessage(null);
    setIsUploadingMedia(true);
    try {
      const uploaded = await uploadMediaFile(file);
      setMediaPreview(uploaded.url);
      setMediaType(uploaded.mediaType);
    } catch (err: any) {
      setActionErrorMessage(err?.message || 'Erreur lors du téléversement du média.');
    } finally {
      setIsUploadingMedia(false);
      e.target.value = '';
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || !userProfile) return;

    setIsPublishing(true);
    setActionErrorMessage(null);
    try {
      let finalMediaUrl = mediaPreview || (mediaUrlInput.trim() ? mediaUrlInput.trim() : undefined);
      let finalMediaType = mediaType;
      if (!mediaPreview && mediaUrlInput.trim()) {
        finalMediaUrl = mediaUrlInput.trim();
        finalMediaType = 'image';
      }

      await createAnnouncement(userProfile, {
        title: title.trim(),
        content: content.trim(),
        mediaUrl: finalMediaUrl,
        mediaType: finalMediaType,
        priority,
        pinned,
      });

      setTitle('');
      setContent('');
      setMediaPreview(null);
      setMediaUrlInput('');
      setMediaType('none');
      setPinned(true);

      setActionSuccessMessage('Annonce officielle diffusée avec succès à tous les utilisateurs d’AgoraLink !');
      setTimeout(() => setActionSuccessMessage(null), 5000);
    } catch (err: any) {
      console.error('Error creating announcement:', err);
      setActionErrorMessage(err?.message || "Erreur lors de la diffusion de l'annonce.");
    } finally {
      setIsPublishing(false);
    }
  };

  const handleStartEdit = (item: Annonce) => {
    setEditingAnnonce(item);
    setEditTitle(item.title);
    setEditContent(item.content);
    setEditPriority(item.priority || 'info');
    setEditPinned(item.pinned ?? true);
  };

  const handleSaveEdit = async () => {
    if (!editingAnnonce || !editTitle.trim() || !editContent.trim()) return;
    setIsSavingEdit(true);
    try {
      await editAnnouncement(editingAnnonce.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        priority: editPriority,
        pinned: editPinned,
      });
      setEditingAnnonce(null);
      setActionSuccessMessage('Annonce mise à jour avec succès.');
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } catch (err: any) {
      console.error('Error updating announcement:', err);
      setActionErrorMessage(err?.message || "Erreur lors de la mise à jour de l'annonce.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteAnnouncement = async (annonceId: string) => {
    if (!window.confirm('Supprimer définitivement cette annonce officielle ?')) return;
    setActionErrorMessage(null);
    try {
      await deleteAnnouncement(annonceId);
      setActionSuccessMessage('Annonce supprimée de la base de données.');
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } catch (err: any) {
      console.error('Error deleting announcement:', err);
      setActionErrorMessage(err?.message || "Erreur lors de la suppression de l'annonce.");
    }
  };

  // Handlers for Member Management
  const handleToggleRole = async (targetUid: string, currentRole: string) => {
    const newRole = currentRole === 'admin' ? 'member' : 'admin';
    setActionErrorMessage(null);
    try {
      await adminUpdateUserRole(targetUid, newRole);
    } catch (err: any) {
      console.error('Error updating role:', err);
      setActionErrorMessage(err?.message || 'Erreur lors du changement de rôle.');
    }
  };

  const handleToggleStatus = async (targetUid: string, currentStatus: string) => {
    const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    setActionErrorMessage(null);
    try {
      await adminUpdateUserStatus(targetUid, newStatus);
    } catch (err: any) {
      console.error('Error updating status:', err);
      setActionErrorMessage(err?.message || 'Erreur lors de la mise à jour du statut.');
    }
  };

  // Handlers for Moderation
  const handleDeletePost = async (postId: string, authorId?: string) => {
    if (!window.confirm('Supprimer définitivement cette publication ?')) return;
    setActionErrorMessage(null);
    try {
      await deletePublication(postId, authorId);
    } catch (err: any) {
      console.error('Error deleting post:', err);
      setActionErrorMessage(err?.message || 'Erreur lors de la suppression de la publication.');
    }
  };

  const handleDeleteReel = async (reelId: string, authorId?: string) => {
    if (!window.confirm('Supprimer définitivement ce Reel ?')) return;
    setActionErrorMessage(null);
    try {
      await deleteReel(reelId, authorId);
    } catch (err: any) {
      console.error('Error deleting reel:', err);
      setActionErrorMessage(err?.message || 'Erreur lors de la suppression du Reel.');
    }
  };

  const filteredMembers = users.filter((u) =>
    u.displayName.toLowerCase().includes(searchMember.toLowerCase()) ||
    u.email.toLowerCase().includes(searchMember.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* HEADER */}
      <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-700 rounded-3xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            onClick={onBack}
            className="p-2 rounded-2xl bg-white/20 hover:bg-white/30 text-white transition shrink-0"
            title="Retour au fil principal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-amber-200" />
              <h2 className="text-xl font-black tracking-tight">Panneau Administratif</h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 uppercase tracking-wide">
                Super Admin
              </span>
            </div>
            <p className="text-xs text-amber-100 mt-1">
              Diffusion d'annonces officielles et contrôle en temps réel · {ADMIN_EMAIL}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleReseed}
            disabled={isReseeding}
            className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-2 border border-white/30"
          >
            <Sparkles className="w-4 h-4 text-amber-200" />
            <span>{isReseeding ? 'Chargement...' : 'Réinitialiser 6 profils'}</span>
          </button>
          <button
            onClick={onBack}
            className="px-4 py-2 bg-white text-slate-900 hover:bg-slate-50 text-xs font-bold rounded-xl shadow-xs transition"
          >
            Quitter le panneau
          </button>
        </div>
      </div>

      {actionSuccessMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 animate-fade-in shadow-xs">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{actionSuccessMessage}</span>
        </div>
      )}

      {actionErrorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2.5 animate-fade-in shadow-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{actionErrorMessage}</span>
          </div>
          <button onClick={() => setActionErrorMessage(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STATS OVERVIEW CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Total Membres</span>
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {users.length}
          </p>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{users.filter((u) => u.status === 'active').length} actifs</span>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Annonces Officielles</span>
            <Megaphone className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {annonces.length}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Diffusées à tous les utilisateurs
          </span>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Publications</span>
            <Grid className="w-5 h-5 text-indigo-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {posts.length}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Flux social en temps réel
          </span>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Signalements</span>
            <AlertTriangle className={`w-5 h-5 ${totalReports > 0 ? 'text-rose-500' : 'text-slate-400'}`} />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {totalReports}
          </p>
          <span className={`text-[11px] font-medium mt-1 block ${totalReports > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {totalReports > 0 ? 'Éléments à modérer' : 'Aucun signalement'}
          </span>
        </div>
      </div>

      {/* ADMIN NAVIGATION TABS */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-fit overflow-x-auto no-scrollbar max-w-full">
        <button
          onClick={() => setActiveTab('announcements')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition flex items-center gap-1.5 ${
            activeTab === 'announcements' ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Annonces Officielles ({annonces.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('members')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'members' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Gestion Membres ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('posts')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'posts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Modération Posts ({posts.length})
        </button>
        <button
          onClick={() => setActiveTab('reels')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'reels' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Modération Reels ({reels.length})
        </button>
        <button
          onClick={() => setActiveTab('stats')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'stats' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Système & Sécurité
        </button>
      </div>

      {/* TAB: ANNONCES OFFICIELLES (DIFFUSION ET GESTION) */}
      {activeTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* CREATION FORM (5 COLS) */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Nouvelle Annonce Officielle</h3>
                <p className="text-xs text-slate-500">
                  Visible par tous les comptes créés et injectée dans le fil d'actualité
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAnnouncement} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Titre de l'annonce *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Lancement des Stories AgoraLink v2.0 🚀"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              {/* PRIORITY SELECTOR */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Niveau de priorité
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPriority('info')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                      priority === 'info'
                        ? 'bg-blue-50 text-blue-700 border-blue-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <span>Information</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPriority('nouveaute')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                      priority === 'nouveaute'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                    <span>Nouveauté</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPriority('urgent')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                      priority === 'urgent'
                        ? 'bg-rose-50 text-rose-700 border-rose-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-rose-600"></span>
                    <span>Urgent</span>
                  </button>
                </div>
              </div>

              {/* MESSAGE CONTENT */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Message détaillé *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Rédigez l'annonce officielle pour la communauté..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 resize-none"
                />
              </div>

              {/* MEDIA ATTACHMENT (IMAGE / VIDEO FILE OR URL) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Photo ou Vidéo d'accompagnement (Optionnel)
                </label>
                
                <div className="flex items-center gap-2">
                  <label className="flex-1 py-2 px-3 border border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center justify-center gap-2 text-xs text-slate-600 transition">
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    <span>{isUploadingMedia ? 'Téléversement en cours...' : 'Choisir un fichier galerie / vidéo'}</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      disabled={isUploadingMedia}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>

                  {mediaPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setMediaPreview(null);
                        setMediaType('none');
                      }}
                      className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition"
                      title="Supprimer le média"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {mediaPreview && (
                  <div className="rounded-xl overflow-hidden max-h-40 border border-slate-200 bg-black">
                    {mediaType === 'video' ? (
                      <video src={mediaPreview} controls className="w-full max-h-40 object-contain mx-auto" />
                    ) : (
                      <img src={mediaPreview} alt="Aperçu" className="w-full max-h-40 object-cover" />
                    )}
                  </div>
                )}
              </div>

              {/* PINNED TOGGLE */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-semibold text-slate-700">
                    Épingler en haut du fil d'actualité
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 cursor-pointer"
                />
              </div>

              <button
                type="submit"
                disabled={isPublishing || isUploadingMedia || !title.trim() || !content.trim()}
                className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {isPublishing ? (
                  <span>Diffusion en cours...</span>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Diffuser l'Annonce Officielle</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* ACTIVE ANNOUNCEMENTS LIST (7 COLS) */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Annonces en ligne ({annonces.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Modifiez, épinglez ou retirez les annonces officielles
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              {annonces.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white transition space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            item.priority === 'urgent'
                              ? 'bg-rose-100 text-rose-700'
                              : item.priority === 'nouveaute'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {item.priority === 'urgent'
                            ? '🚨 Urgent'
                            : item.priority === 'nouveaute'
                            ? '🚀 Nouveauté'
                            : 'ℹ️ Information'}
                        </span>

                        {item.pinned && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 flex items-center gap-1">
                            <Pin className="w-2.5 h-2.5" />
                            Épinglée
                          </span>
                        )}

                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(item.createdAt).toLocaleDateString('fr-FR', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-slate-900">{item.title}</h4>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleStartEdit(item)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                        title="Modifier l'annonce"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteAnnouncement(item.id)}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                        title="Supprimer l'annonce"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                    {item.content}
                  </p>

                  {item.mediaUrl && (
                    <div className="rounded-xl overflow-hidden max-h-48 border border-slate-200 bg-slate-100">
                      {item.mediaType === 'video' ? (
                        <video src={item.mediaUrl} controls className="w-full max-h-48 object-contain" />
                      ) : (
                        <img src={item.mediaUrl} alt={item.title} className="w-full max-h-48 object-cover" />
                      )}
                    </div>
                  )}
                </div>
              ))}

              {annonces.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400">
                  Aucune annonce officielle publiée. Rédigez votre première annonce à gauche !
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT ANNOUNCEMENT MODAL */}
      {editingAnnonce && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h4 className="text-sm font-bold text-slate-900">Modifier l'Annonce Officielle</h4>
              <button
                onClick={() => setEditingAnnonce(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Titre</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Priorité</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditPriority('info')}
                    className={`py-1.5 text-xs font-semibold rounded-xl border ${
                      editPriority === 'info' ? 'bg-blue-50 text-blue-700 border-blue-400' : 'bg-slate-50'
                    }`}
                  >
                    Info
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditPriority('nouveaute')}
                    className={`py-1.5 text-xs font-semibold rounded-xl border ${
                      editPriority === 'nouveaute' ? 'bg-emerald-50 text-emerald-700 border-emerald-400' : 'bg-slate-50'
                    }`}
                  >
                    Nouveauté
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditPriority('urgent')}
                    className={`py-1.5 text-xs font-semibold rounded-xl border ${
                      editPriority === 'urgent' ? 'bg-rose-50 text-rose-700 border-rose-400' : 'bg-slate-50'
                    }`}
                  >
                    Urgent
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Message</label>
                <textarea
                  rows={4}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-medium text-slate-700">Épinglée en haut</span>
                <input
                  type="checkbox"
                  checked={editPinned}
                  onChange={(e) => setEditPinned(e.target.checked)}
                  className="w-4 h-4 text-amber-600 rounded cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingAnnonce(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSavingEdit}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
              >
                {isSavingEdit ? 'Enregistrement...' : 'Enregistrer les modifications'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: GESTION DES MEMBRES */}
      {activeTab === 'members' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Membres inscrits ({users.length})</h3>
              <p className="text-xs text-slate-500">Promouvoir, rétrograder ou suspendre les comptes</p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Filtrer par nom ou e-mail..."
                value={searchMember}
                onChange={(e) => setSearchMember(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-3">Membre</th>
                  <th className="py-2.5 px-3">Rôle</th>
                  <th className="py-2.5 px-3">Statut</th>
                  <th className="py-2.5 px-3">MFA</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMembers.map((member) => {
                  const isMainAdmin = member.email.toLowerCase().trim() === ADMIN_EMAIL;
                  return (
                    <tr key={member.uid} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={member.photoURL}
                            alt={member.displayName}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block truncate max-w-[150px]">
                              {member.displayName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {member.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <RoleBadge role={member.role} size="sm" />
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            member.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              member.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          ></span>
                          {member.status === 'active' ? 'Actif' : 'Suspendu'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {member.mfaEnabled ? (
                          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Actif
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Non</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleToggleRole(member.uid, member.role)}
                            disabled={isMainAdmin}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition disabled:opacity-40"
                            title={member.role === 'admin' ? 'Rétrograder en Membre' : 'Promouvoir en Admin'}
                          >
                            {member.role === 'admin' ? 'Rétrograder' : 'Promouvoir'}
                          </button>

                          <button
                            onClick={() => handleToggleStatus(member.uid, member.status)}
                            disabled={isMainAdmin}
                            className={`p-1.5 rounded-lg transition disabled:opacity-40 ${
                              member.status === 'suspended'
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                            title={member.status === 'suspended' ? 'Réactiver le compte' : 'Suspendre le compte'}
                          >
                            {member.status === 'suspended' ? (
                              <UserCheck className="w-4 h-4" />
                            ) : (
                              <UserX className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: MODÉRATION DES POSTS */}
      {activeTab === 'posts' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Publications actives ({posts.length})</h3>
            <span className="text-xs text-slate-500">Suppression immédiate autorisée</span>
          </div>

          <div className="space-y-3">
            {posts.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <img
                    src={p.authorPhoto}
                    alt={p.authorName}
                    className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-slate-900">{p.authorName}</span>
                      <RoleBadge role={p.authorRole} size="sm" />
                      {p.isAnnouncement && (
                        <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold">
                          📢 Annonce Officielle
                        </span>
                      )}
                      {p.isFlagged && (
                        <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded font-bold">
                          Signalé
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 line-clamp-2 mt-1">{p.content}</p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1 font-mono">
                      <span>{p.likesCount} likes</span>
                      <span>·</span>
                      <span>{p.commentsCount} commentaires</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => flagPublication(p.id, !p.isFlagged)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200 text-xs font-medium transition"
                  >
                    {p.isFlagged ? 'Désignaler' : 'Signaler'}
                  </button>
                  <button
                    onClick={() => handleDeletePost(p.id, p.authorId)}
                    className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition"
                    title="Supprimer la publication"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {posts.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">Aucune publication à modérer.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB: MODÉRATION DES REELS */}
      {activeTab === 'reels' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Reels vidéo ({reels.length})</h3>
            <span className="text-xs text-slate-500">Contrôle des vidéos verticales</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {reels.map((r) => (
              <div
                key={r.id}
                className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2"
              >
                <div className="relative aspect-[9/16] bg-black rounded-xl overflow-hidden">
                  <video src={r.videoUrl} className="w-full h-full object-cover" />
                  <div className="absolute top-2 right-2">
                    <button
                      onClick={() => handleDeleteReel(r.id, r.authorId)}
                      className="p-1.5 bg-rose-600 text-white rounded-full shadow-md hover:bg-rose-700 transition"
                      title="Supprimer ce Reel"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{r.title}</h4>
                  <p className="text-[10px] text-slate-500">Par {r.authorName}</p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{r.likesCount} likes</p>
                </div>
              </div>
            ))}

            {reels.length === 0 && (
              <div className="col-span-full text-center py-6 text-xs text-slate-400">
                Aucun Reel à modérer.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: SYSTÈME & SÉCURITÉ */}
      {activeTab === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Règles de sécurité & Rôle Administrateur</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Attribution automatique configurée : L'adresse <strong>{ADMIN_EMAIL}</strong> bénéficie
              de tous les privilèges d'administration, de modération et de diffusion sur AgoraLink.
            </p>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-mono text-slate-700 space-y-1">
              <div>• Base de données : <strong>PostgreSQL + Temps réel WebSocket</strong></div>
              <div>• Stockage médias : <strong>Vercel Blob (OIDC) avec repli sécurisé</strong></div>
              <div>• Diffusion annonces : <strong>Persistée & synchronisée en direct</strong></div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-500" />
              <span>Diffusion Permanente</span>
            </h3>
            <p className="text-xs text-slate-600">
              Chaque annonce enregistrée est persistée pour tous les utilisateurs existants et futurs dans la base de données.
            </p>
            <button
              onClick={() => setActiveTab('announcements')}
              className="w-full py-2.5 px-4 bg-gradient-to-r from-amber-500 to-indigo-600 text-white font-semibold text-xs rounded-xl shadow-xs transition"
            >
              Créer une annonce officielle maintenant
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
