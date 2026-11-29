import React, { useState, useEffect } from 'react';
import {
  Camera,
  ShieldCheck,
  ShieldAlert,
  Share2,
  Edit3,
  LogOut,
  Grid,
  Film,
  Check,
  Smartphone,
  ExternalLink,
  MapPin,
  Briefcase,
  Calendar,
  Users,
  Image,
  UserPlus,
  UserCheck,
  UserMinus,
  MessageCircle,
  X,
} from 'lucide-react';
import { useAuth, ADMIN_EMAIL } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { RoleBadge } from '../common/RoleBadge';
import { EditProfileModal } from './EditProfileModal';
import { PostCard } from '../feed/PostCard';
import {
  subscribeToPublications,
  subscribeToReels,
  subscribeToUsers,
  subscribeToFriendRequests,
  subscribeToSentFriendRequests,
  subscribeToFriendships,
  sendFriendRequest,
  acceptFriendRequest,
  cancelFriendRequest,
  removeFriendship,
  toggleFollowUser,
  getFollowingUserIds,
} from '../../firebase/firestoreService';
import type { Post, Reel, UserProfile, FriendRequest } from '../../firebase/types';

interface ProfileViewProps {
  targetUserId?: string | null;
  onOpenMfaModal: () => void;
  onOpenAdminPanel: () => void;
  onOpenAuthModal: () => void;
  onStartChatWithUser?: (user: UserProfile) => void;
}

export function ProfileView({
  targetUserId,
  onOpenMfaModal,
  onOpenAdminPanel,
  onOpenAuthModal,
  onStartChatWithUser,
}: ProfileViewProps) {
  const { userProfile, isAdmin, logout } = useAuth();
  const { soundEnabled, toggleSound } = useNotifications();

  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [activeProfileTab, setActiveProfileTab] = useState<'posts' | 'about' | 'friends' | 'photos' | 'reels'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [copiedShare, setCopiedShare] = useState(false);
  
  // Real-time friendship state
  const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<FriendRequest[]>([]);
  const [friendships, setFriendships] = useState<FriendRequest[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [friendActionLoading, setFriendActionLoading] = useState(false);

  // Subscribe to all users to resolve target profile
  useEffect(() => {
    const unsub = subscribeToUsers((users) => setAllUsers(users));
    return () => unsub && unsub();
  }, []);

  // Determine active profile to display (viewing other user or self)
  const isViewingSelf = !targetUserId || targetUserId === userProfile?.uid;
  const viewedProfile: UserProfile | undefined = isViewingSelf
    ? userProfile || undefined
    : allUsers.find((u) => u.uid === targetUserId) || userProfile || undefined;

  // Listen to friendships and requests for current user
  useEffect(() => {
    if (!userProfile) return;

    const unsubSent = subscribeToSentFriendRequests(userProfile.uid, (reqs) => {
      setSentRequests(reqs);
    });

    const unsubRecv = subscribeToFriendRequests(userProfile.uid, (reqs) => {
      setReceivedRequests(reqs);
    });

    const unsubFriends = subscribeToFriendships(userProfile.uid, (friends) => {
      setFriendships(friends);
    });

    return () => {
      unsubSent && unsubSent();
      unsubRecv && unsubRecv();
      unsubFriends && unsubFriends();
    };
  }, [userProfile?.uid]);

  useEffect(() => {
    if (!userProfile || !viewedProfile || userProfile.uid === viewedProfile.uid) {
      setIsFollowing(false);
      return;
    }
    let active = true;
    getFollowingUserIds().then((ids) => {
      if (active) setIsFollowing(ids.includes(viewedProfile.uid));
    });
    return () => {
      active = false;
    };
  }, [userProfile?.uid, viewedProfile?.uid]);

  // Load posts & reels for viewed profile
  useEffect(() => {
    if (!viewedProfile) return;

    const unsubPosts = subscribeToPublications((allPosts) => {
      setPosts(allPosts.filter((p) => p.authorId === viewedProfile.uid));
    });

    const unsubReels = subscribeToReels((allReels) => {
      setReels(allReels.filter((r) => r.authorId === viewedProfile.uid));
    });

    return () => {
      unsubPosts && unsubPosts();
      unsubReels && unsubReels();
    };
  }, [viewedProfile?.uid]);

  // Friendship relations
  const isFriend = friendships.some(
    (f) =>
      (f.senderId === userProfile?.uid && f.receiverId === viewedProfile?.uid) ||
      (f.receiverId === userProfile?.uid && f.senderId === viewedProfile?.uid)
  );

  const existingSentRequest = sentRequests.find((r) => r.receiverId === viewedProfile?.uid);
  const existingReceivedRequest = receivedRequests.find((r) => r.senderId === viewedProfile?.uid);

  const handleShareProfile = () => {
    if (viewedProfile && navigator.clipboard) {
      navigator.clipboard.writeText(`${window.location.origin}/#user-${viewedProfile.uid}`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const handleSendFriendRequest = async () => {
    if (!userProfile) {
      onOpenAuthModal();
      return;
    }
    if (!viewedProfile) return;

    setFriendActionLoading(true);
    try {
      await sendFriendRequest(userProfile, viewedProfile);
    } catch (err) {
      console.error('Error sending friend request:', err);
    } finally {
      setFriendActionLoading(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!existingSentRequest) return;
    setFriendActionLoading(true);
    try {
      await cancelFriendRequest(existingSentRequest.id);
    } catch (err) {
      console.error('Error canceling request:', err);
    } finally {
      setFriendActionLoading(false);
    }
  };

  const handleAcceptRequest = async () => {
    if (!existingReceivedRequest) return;
    setFriendActionLoading(true);
    try {
      await acceptFriendRequest(
        existingReceivedRequest.id,
        existingReceivedRequest.senderId,
        existingReceivedRequest.receiverId
      );
    } catch (err) {
      console.error('Error accepting friend request:', err);
    } finally {
      setFriendActionLoading(false);
    }
  };

  const handleRemoveFriend = async () => {
    if (!userProfile || !viewedProfile) return;
    if (!window.confirm(`Retirer ${viewedProfile.displayName} de votre liste d'amis ?`)) return;

    const friendship = friendships.find(
      (f) =>
        (f.senderId === userProfile.uid && f.receiverId === viewedProfile.uid) ||
        (f.receiverId === userProfile.uid && f.senderId === viewedProfile.uid)
    );
    if (!friendship) return;

    setFriendActionLoading(true);
    try {
      await removeFriendship(friendship.id, userProfile.uid, viewedProfile.uid);
    } catch (err) {
      console.error('Error removing friend:', err);
    } finally {
      setFriendActionLoading(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!userProfile) {
      onOpenAuthModal();
      return;
    }
    if (!viewedProfile) return;

    const nextState = !isFollowing;
    setIsFollowing(nextState);
    try {
      await toggleFollowUser(userProfile.uid, viewedProfile.uid, !nextState);
    } catch (err) {
      console.error('Error updating follow:', err);
    }
  };

  if (!viewedProfile) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12">
        <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 mb-1">Votre profil AgoraLink</h3>
        <p className="text-xs text-slate-500 mb-6">
          Connectez-vous pour personnaliser votre profil, ajouter des amis et accéder à votre espace.
        </p>
        <button
          onClick={onOpenAuthModal}
          className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition"
        >
          Se connecter
        </button>
      </div>
    );
  }

  // Filter photos from user posts
  const userPhotos = posts.filter((p) => p.mediaUrl).map((p) => p.mediaUrl as string);

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* FACEBOOK STYLE COVER & AVATAR HEADER */}
      <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs relative">
        
        {/* COVER PHOTO */}
        <div className="relative h-44 sm:h-64 w-full bg-slate-900 group">
          <img
            src={viewedProfile.coverURL || 'https://images.unsplash.com/photo-1707343843437-caacff5cfa74?auto=format&fit=crop&w=1200&q=80'}
            alt="Couverture"
            className="w-full h-full object-cover"
          />
          {isViewingSelf && (
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="absolute top-4 right-4 py-1.5 px-3 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-semibold backdrop-blur-md flex items-center gap-1.5 transition opacity-90 hover:opacity-100"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Changer couverture</span>
            </button>
          )}
        </div>

        {/* AVATAR & HEADER DETAILS */}
        <div className="px-5 sm:px-8 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-16 sm:-mt-20 gap-4 mb-4">
            
            <div className="relative inline-block">
              <div className="p-1 rounded-full bg-white shadow-md inline-block relative">
                <img
                  src={viewedProfile.photoURL}
                  alt={viewedProfile.displayName}
                  className="w-24 h-24 sm:w-32 sm:h-32 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
                {viewedProfile.isOnline && (
                  <span
                    className="absolute bottom-2 right-2 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow-xs"
                    title="En ligne"
                  />
                )}
              </div>
              {isViewingSelf && (
                <button
                  onClick={() => setIsEditModalOpen(true)}
                  className="absolute bottom-1 right-1 p-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-md transition"
                  title="Modifier l'avatar"
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* ACTION BUTTONS (SELF VS VIEWING OTHER MEMBER) */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {isViewingSelf ? (
                <>
                  <button
                    onClick={() => setIsEditModalOpen(true)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Modifier mon profil</span>
                  </button>

                  <button
                    onClick={onOpenMfaModal}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 border ${
                      viewedProfile.mfaEnabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5 text-blue-600" />
                    <span>MFA SMS</span>
                    {viewedProfile.mfaEnabled && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    )}
                  </button>

                  <button
                    onClick={handleShareProfile}
                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
                    title="Partager mon profil"
                  >
                    {copiedShare ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={logout}
                    className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition"
                    title="Déconnexion"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  {/* FRIENDSHIP STATUS BUTTON */}
                  {isFriend ? (
                    <div className="flex items-center gap-1">
                      <span className="px-3.5 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-xl flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Amis</span>
                      </span>
                      <button
                        onClick={handleRemoveFriend}
                        disabled={friendActionLoading}
                        className="p-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 rounded-xl transition"
                        title="Retirer des amis"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : existingReceivedRequest ? (
                    <button
                      onClick={handleAcceptRequest}
                      disabled={friendActionLoading}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accepter la demande</span>
                    </button>
                  ) : existingSentRequest ? (
                    <button
                      onClick={handleCancelRequest}
                      disabled={friendActionLoading}
                      className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                      title="Annuler l'invitation"
                    >
                      <X className="w-3.5 h-3.5 text-slate-500" />
                      <span>Demande envoyée (Annuler)</span>
                    </button>
                  ) : (
                    <button
                      onClick={handleSendFriendRequest}
                      disabled={friendActionLoading}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shadow-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Ajouter en ami</span>
                    </button>
                  )}

                  {onStartChatWithUser && (
                    <button
                      onClick={() => onStartChatWithUser(viewedProfile)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-blue-600" />
                      <span>Message</span>
                    </button>
                  )}

                  <button
                    onClick={handleToggleFollow}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition ${
                      isFollowing
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {isFollowing ? 'Abonné' : "S'abonner"}
                  </button>

                  <button
                    onClick={handleShareProfile}
                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
                    title="Partager le profil"
                  >
                    {copiedShare ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
                  </button>
                </>
              )}
            </div>

          </div>

          {/* NAME, ROLE BADGE & LOCALISATION */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                {viewedProfile.displayName}
              </h2>
              <RoleBadge role={viewedProfile.role} size="md" />
              {viewedProfile.isOnline && (
                <span className="text-xs font-medium text-emerald-600 flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  En ligne
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              {viewedProfile.profession && (
                <span className="flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                  {viewedProfile.profession}
                </span>
              )}
              {viewedProfile.city && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {viewedProfile.city}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Membre depuis {new Date(viewedProfile.createdAt).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}
              </span>
            </div>

            {viewedProfile.bio && (
              <p className="text-sm text-slate-700 pt-2 max-w-2xl leading-relaxed">
                {viewedProfile.bio}
              </p>
            )}
          </div>

          {/* COUNTERS */}
          <div className="flex items-center gap-6 sm:gap-8 pt-5 mt-5 border-t border-slate-100">
            <div>
              <span className="text-base sm:text-lg font-black text-slate-900 block tabular-nums">
                {viewedProfile.friendsCount ?? 24}
              </span>
              <span className="text-xs text-slate-400 font-medium">Amis</span>
            </div>
            <div>
              <span className="text-base sm:text-lg font-black text-slate-900 block tabular-nums">
                {viewedProfile.followersCount}
              </span>
              <span className="text-xs text-slate-400 font-medium">Abonnés</span>
            </div>
            <div>
              <span className="text-base sm:text-lg font-black text-slate-900 block tabular-nums">
                {posts.length}
              </span>
              <span className="text-xs text-slate-400 font-medium">Publications</span>
            </div>
            <div>
              <span className="text-base sm:text-lg font-black text-slate-900 block tabular-nums">
                {reels.length}
              </span>
              <span className="text-xs text-slate-400 font-medium">Reels</span>
            </div>
          </div>

          {/* PROMINENT ADMIN PANEL BUTTON (SHOWN ONLY IF ADMIN) */}
          {isAdmin && isViewingSelf && (
            <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-600 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Privilèges Administrateur Actifs</h4>
                  <p className="text-xs text-amber-100">
                    Modérez les publications, gérez les membres et diffusez les annonces AgoraLink.
                  </p>
                </div>
              </div>

              <button
                onClick={onOpenAdminPanel}
                className="py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-2 shrink-0"
              >
                <span>Ouvrir le Panneau Administratif</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        </div>

        {/* FACEBOOK STYLE PROFILE TABS */}
        <div className="px-5 sm:px-8 border-t border-slate-100 flex items-center gap-2 overflow-x-auto no-scrollbar py-2">
          <button
            onClick={() => setActiveProfileTab('posts')}
            className={`px-3 py-2 text-xs font-bold rounded-xl transition ${
              activeProfileTab === 'posts'
                ? 'bg-blue-50 text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Publications ({posts.length})
          </button>
          <button
            onClick={() => setActiveProfileTab('about')}
            className={`px-3 py-2 text-xs font-bold rounded-xl transition ${
              activeProfileTab === 'about'
                ? 'bg-blue-50 text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            À propos
          </button>
          <button
            onClick={() => setActiveProfileTab('friends')}
            className={`px-3 py-2 text-xs font-bold rounded-xl transition ${
              activeProfileTab === 'friends'
                ? 'bg-blue-50 text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Amis ({viewedProfile.friendsCount ?? 24})
          </button>
          <button
            onClick={() => setActiveProfileTab('photos')}
            className={`px-3 py-2 text-xs font-bold rounded-xl transition ${
              activeProfileTab === 'photos'
                ? 'bg-blue-50 text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Photos ({userPhotos.length})
          </button>
          <button
            onClick={() => setActiveProfileTab('reels')}
            className={`px-3 py-2 text-xs font-bold rounded-xl transition ${
              activeProfileTab === 'reels'
                ? 'bg-blue-50 text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Reels ({reels.length})
          </button>
        </div>
      </div>

      {/* TAB 1: PUBLICATIONS */}
      {activeProfileTab === 'posts' && (
        <div className="space-y-4">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
          {posts.length === 0 && (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-400 text-xs">
              Aucune publication partagée pour le moment.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: À PROPOS (FACEBOOK STYLE) */}
      {activeProfileTab === 'about' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Informations & Coordonnées</h3>
          
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50">
              <Briefcase className="w-5 h-5 text-blue-600 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Profession</span>
                <span className="font-semibold text-slate-800">
                  {viewedProfile.profession || 'Membre professionnel AgoraLink'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50">
              <MapPin className="w-5 h-5 text-rose-500 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Ville de résidence</span>
                <span className="font-semibold text-slate-800">
                  {viewedProfile.city || 'Non renseignée'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50">
              <Calendar className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Inscription</span>
                <span className="font-semibold text-slate-800">
                  {new Date(viewedProfile.createdAt).toLocaleDateString('fr-FR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Sécurité & Vérification</span>
                <span className="font-semibold text-slate-800">
                  {viewedProfile.mfaEnabled ? 'Compte vérifié avec MFA SMS actif' : 'Compte vérifié standard'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AMIS */}
      {activeProfileTab === 'friends' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Amis de {viewedProfile.displayName}</h3>
            <span className="text-xs text-slate-400">{allUsers.length} membres sur AgoraLink</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {allUsers.filter((u) => u.uid !== viewedProfile.uid).map((friend) => (
              <div
                key={friend.uid}
                className="p-3 rounded-2xl border border-slate-200/80 bg-slate-50 flex items-center gap-2.5"
              >
                <div className="relative">
                  <img
                    src={friend.photoURL}
                    alt={friend.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                  {friend.isOnline && (
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block truncate">
                    {friend.displayName}
                  </span>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {friend.city || 'AgoraLink'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PHOTOS */}
      {activeProfileTab === 'photos' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Photos partagées</h3>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {userPhotos.map((photo, idx) => (
              <div
                key={idx}
                className="rounded-2xl overflow-hidden aspect-square bg-slate-100 border border-slate-200 shadow-2xs group"
              >
                <img
                  src={photo}
                  alt="Galerie"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
              </div>
            ))}

            {userPhotos.length === 0 && (
              <div className="col-span-full text-center py-8 text-xs text-slate-400">
                Aucune photo partagée pour l'instant.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: REELS */}
      {activeProfileTab === 'reels' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Reels vidéo</h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {reels.map((reel) => (
              <div
                key={reel.id}
                className="relative rounded-2xl overflow-hidden aspect-[9/16] bg-black group shadow-sm"
              >
                <video
                  src={reel.videoUrl}
                  className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2.5 text-white">
                  <span className="text-xs font-bold line-clamp-1">{reel.title}</span>
                  <span className="text-[10px] text-white/80">{reel.likesCount} likes</span>
                </div>
              </div>
            ))}

            {reels.length === 0 && (
              <div className="col-span-full text-center py-8 text-xs text-slate-400">
                Aucun Reel vidéo partagé pour l'instant.
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDIT PROFILE MODAL */}
      <EditProfileModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
      />

    </div>
  );
}
