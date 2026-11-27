/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Plus,
  Flame,
  Clock,
  Bookmark,
  Film,
  Send,
  Image,
  RefreshCw,
  ShieldAlert,
  Megaphone,
  Pin,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Navbar } from './components/layout/Navbar';
import { BottomNav } from './components/layout/BottomNav';
import { Sidebar } from './components/layout/Sidebar';
import { RightPanel } from './components/layout/RightPanel';
import { NotificationBanner } from './components/notifications/NotificationBanner';
import { StoryBar } from './components/stories/StoryBar';
import { FriendsView } from './components/friends/FriendsView';
import { PostCard } from './components/feed/PostCard';
import { CreatePostModal } from './components/feed/CreatePostModal';
import { ReelsView } from './components/reels/ReelsView';
import { CreateReelModal } from './components/reels/CreateReelModal';
import { MessagesView } from './components/messages/MessagesView';
import { NotificationsView } from './components/notifications/NotificationsView';
import { ProfileView } from './components/profile/ProfileView';
import { AdminPanel } from './components/admin/AdminPanel';
import { AuthModal } from './components/auth/AuthModal';
import { MfaModal } from './components/auth/MfaModal';
import { SearchModal } from './components/common/SearchModal';
import {
  subscribeToPublications,
  subscribeToFavorites,
  subscribeToAnnouncements,
} from './firebase/firestoreService';
import { checkAndSeedRealisticProfiles } from './firebase/seedRealisticCommunity';
import type { Post, UserProfile, Annonce } from './firebase/types';

function MainAppContent() {
  const { userProfile, isAdmin, loading } = useAuth();

  // Navigation states
  const [currentTab, setCurrentTab] = useState<string>('Accueil');
  const [feedFilter, setFeedFilter] = useState<'all' | 'announcements' | 'trending' | 'favorites'>('all');
  const [selectedTargetUserId, setSelectedTargetUserId] = useState<string | null>(null);

  // Posts, Announcements & Favorites in feed
  const [posts, setPosts] = useState<Post[]>([]);
  const [announcements, setAnnouncements] = useState<Annonce[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [selectedChatMember, setSelectedChatMember] = useState<UserProfile | null>(null);

  // Modals state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMfaModalOpen, setIsMfaModalOpen] = useState(false);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [isCreateReelOpen, setIsCreateReelOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [showMobileCreateSheet, setShowMobileCreateSheet] = useState(false);

  // Automatic seeding of the 6 realistic test profiles and community data
  useEffect(() => {
    checkAndSeedRealisticProfiles().catch((err) => {
      console.warn('Community seeding check warning:', err);
    });
  }, []);

  // Real-time Firestore publications listener
  useEffect(() => {
    const unsubPosts = subscribeToPublications((allPosts) => {
      setPosts(allPosts);
    });
    return () => unsubPosts && unsubPosts();
  }, []);

  // Real-time Firestore announcements listener
  useEffect(() => {
    const unsubAnn = subscribeToAnnouncements((allAnn) => {
      setAnnouncements(allAnn);
    });
    return () => unsubAnn && unsubAnn();
  }, []);

  // Real-time Firestore favorites listener
  useEffect(() => {
    if (!userProfile) {
      setFavorites([]);
      return;
    }
    const unsubFav = subscribeToFavorites(userProfile.uid, (favIds) => {
      setFavorites(favIds);
    });
    return () => unsubFav && unsubFav();
  }, [userProfile?.uid]);

  // Tab navigation wrapper: resets target profile when clicking Profile tab
  const handleNavigateTab = (tab: string) => {
    if (tab === 'Profil') {
      setSelectedTargetUserId(null);
    }
    setCurrentTab(tab);
  };

  // View another member's profile
  const handleViewAuthorProfile = (authorId: string) => {
    setSelectedTargetUserId(authorId);
    setCurrentTab('Profil');
  };

  // Handle direct message click from RightPanel or Search
  const handleSelectMemberForChat = (targetUser: UserProfile) => {
    setSelectedChatMember(targetUser);
    setCurrentTab('Messages');
  };

  const handleFilterTag = (tag: string) => {
    setFeedFilter('all');
    setCurrentTab('Accueil');
  };

  // Filtered posts logic
  let displayPosts = [...posts];
  if (feedFilter === 'announcements') {
    displayPosts = displayPosts.filter((p) => p.isAnnouncement);
  } else if (feedFilter === 'trending') {
    displayPosts.sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
  } else if (feedFilter === 'favorites') {
    displayPosts = displayPosts.filter((p) => favorites.includes(p.id));
  }

  // Active pinned announcement to showcase at top
  const pinnedAnnouncement = announcements.find((a) => a.pinned);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col antialiased">
      
      {/* FLOATING REAL-TIME NOTIFICATION BANNER */}
      <NotificationBanner onNavigateToTab={handleNavigateTab} />

      {/* TOP NAVIGATION BAR */}
      <Navbar
        currentTab={currentTab}
        onNavigateTab={handleNavigateTab}
        onOpenCreateModal={() => setIsCreatePostOpen(true)}
        onOpenSearchModal={() => setIsSearchModalOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
      />

      {/* MAIN VIEWPORT CONTAINER */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pb-20 md:pb-8">
        <div className="flex justify-center gap-6 lg:gap-8">
          
          {/* DESKTOP LEFT SIDEBAR */}
          <Sidebar
            currentTab={currentTab}
            onNavigateTab={handleNavigateTab}
            onOpenMfaModal={() => setIsMfaModalOpen(true)}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />

          {/* MAIN CONTENT WORKSPACE */}
          <main className="flex-1 max-w-2xl w-full py-4 sm:py-6 min-w-0">
            
            {/* TAB: ACCUEIL (HOME FEED) */}
            {currentTab === 'Accueil' && (
              <div className="space-y-4 sm:space-y-5">
                
                {/* STORIES HIGHLIGHT BAR (FACEBOOK STYLE 24H INTERACTIVE STORIES) */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-3 sm:p-4 shadow-xs">
                  <StoryBar />
                </div>

                {/* PINNED ANNOUNCEMENT BANNER FOR ALL CREATED ACCOUNTS */}
                {pinnedAnnouncement && (
                  <div className="rounded-3xl p-4 bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-700 text-white shadow-md flex items-start justify-between gap-3 animate-fade-in">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 rounded-2xl bg-white/20 text-white shrink-0 mt-0.5">
                        <Megaphone className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-300 text-amber-950 uppercase tracking-wide">
                            {pinnedAnnouncement.priority === 'urgent'
                              ? '🚨 Urgent'
                              : pinnedAnnouncement.priority === 'nouveaute'
                              ? '🚀 Nouveauté'
                              : 'ℹ️ Annonce Officielle'}
                          </span>
                          <span className="text-[11px] text-amber-100 flex items-center gap-1">
                            <Pin className="w-3 h-3" />
                            Épinglée par la Direction
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white">{pinnedAnnouncement.title}</h3>
                        <p className="text-xs text-amber-100 line-clamp-2 mt-0.5">
                          {pinnedAnnouncement.content}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => setFeedFilter('announcements')}
                      className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold whitespace-nowrap transition shrink-0"
                    >
                      Voir tout
                    </button>
                  </div>
                )}

                {/* INLINE CREATE POST TRIGGER BOX (FACEBOOK STYLE) */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
                  <div className="flex items-center gap-3">
                    <img
                      src={userProfile?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
                      alt="Votre avatar"
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!userProfile) setIsAuthModalOpen(true);
                        else setIsCreatePostOpen(true);
                      }}
                      className="flex-1 text-left px-4 py-2.5 text-xs text-slate-400 bg-slate-50 hover:bg-slate-100 hover:text-slate-600 rounded-2xl border border-slate-200/80 transition"
                    >
                      {userProfile
                        ? `Quoi de neuf aujourd'hui, ${userProfile.displayName.split(' ')[0]} ?`
                        : 'Connectez-vous pour partager une publication sur AgoraLink...'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!userProfile) setIsAuthModalOpen(true);
                        else setIsCreatePostOpen(true);
                      }}
                      className="p-2.5 rounded-2xl bg-blue-50 text-blue-600 hover:bg-blue-100 transition shrink-0"
                      title="Partager une photo ou vidéo"
                    >
                      <Image className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* FEED SEGMENTED FILTERS */}
                <div className="flex items-center justify-between px-1 flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl overflow-x-auto no-scrollbar max-w-full">
                    <button
                      onClick={() => setFeedFilter('all')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition shrink-0 ${
                        feedFilter === 'all'
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Pour vous</span>
                    </button>

                    <button
                      onClick={() => setFeedFilter('announcements')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition shrink-0 ${
                        feedFilter === 'announcements'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-amber-800 bg-amber-50 hover:bg-amber-100'
                      }`}
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Annonces ({posts.filter((p) => p.isAnnouncement).length})</span>
                    </button>

                    <button
                      onClick={() => setFeedFilter('trending')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition shrink-0 ${
                        feedFilter === 'trending'
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>Tendances</span>
                    </button>

                    <button
                      onClick={() => setFeedFilter('favorites')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition shrink-0 ${
                        feedFilter === 'favorites'
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Favoris ({favorites.length})</span>
                    </button>
                  </div>

                  <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
                    {displayPosts.length} publication{displayPosts.length > 1 ? 's' : ''}
                  </span>
                </div>

                {/* FEED POSTS LIST */}
                <div className="space-y-4">
                  {displayPosts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      isFavorited={favorites.includes(post.id)}
                      onOpenAuthModal={() => setIsAuthModalOpen(true)}
                      onViewAuthorProfile={handleViewAuthorProfile}
                    />
                  ))}

                  {displayPosts.length === 0 && (
                    <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400">
                      <Clock className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold text-slate-700">Aucune publication dans cette vue</p>
                      <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                        Partagez vos idées ou changez de filtre pour découvrir les nouveautés.
                      </p>
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* TAB: AMIS ET SUGGESTIONS */}
            {currentTab === 'Amis' && (
              <FriendsView
                onStartChatWithUser={handleSelectMemberForChat}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
                onViewUserProfile={(u) => handleViewAuthorProfile(u.uid)}
              />
            )}

            {/* TAB: REELS */}
            {currentTab === 'Reels' && (
              <ReelsView
                onOpenCreateReel={() => setIsCreateReelOpen(true)}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {/* TAB: MESSAGES */}
            {currentTab === 'Messages' && (
              <MessagesView
                initialTargetUser={selectedChatMember}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {/* TAB: NOTIFICATIONS */}
            {currentTab === 'Notifs' && (
              <NotificationsView onNavigateTab={handleNavigateTab} />
            )}

            {/* TAB: FAVORIS */}
            {currentTab === 'Favoris' && (
              <div className="space-y-4">
                <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Bookmark className="w-5 h-5 text-amber-500 fill-amber-500" />
                    <h2 className="text-base font-bold text-slate-900">Mes publications enregistrées</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Retrouvez ici tous les contenus ajoutés à vos favoris
                  </p>
                </div>

                {posts.filter((p) => favorites.includes(p.id)).map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    isFavorited={true}
                    onOpenAuthModal={() => setIsAuthModalOpen(true)}
                    onViewAuthorProfile={handleViewAuthorProfile}
                  />
                ))}

                {posts.filter((p) => favorites.includes(p.id)).length === 0 && (
                  <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400">
                    <Bookmark className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-xs font-semibold text-slate-700">Aucun favori pour le moment</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Cliquez sur le signet d'un post pour le retrouver ici.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB: PROFIL */}
            {currentTab === 'Profil' && (
              <ProfileView
                targetUserId={selectedTargetUserId}
                onOpenMfaModal={() => setIsMfaModalOpen(true)}
                onOpenAdminPanel={() => handleNavigateTab('Admin')}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
                onStartChatWithUser={handleSelectMemberForChat}
              />
            )}

            {/* TAB: ADMIN PANEL */}
            {currentTab === 'Admin' && (
              <AdminPanel onBack={() => handleNavigateTab('Accueil')} />
            )}

          </main>

          {/* DESKTOP RIGHT PANEL */}
          <RightPanel
            onSelectMemberForChat={handleSelectMemberForChat}
            onFilterTag={handleFilterTag}
            onViewUserProfile={(u) => handleViewAuthorProfile(u.uid)}
          />

        </div>
      </div>

      {/* MOBILE FIXED BOTTOM NAVIGATION */}
      <BottomNav
        currentTab={currentTab}
        onNavigateTab={handleNavigateTab}
        onOpenCreateMenu={() => setShowMobileCreateSheet(true)}
      />

      {/* MOBILE FLOATING "+" ACTION SHEET */}
      {showMobileCreateSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in md:hidden">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 text-center pb-2 border-b border-slate-100">
              Que souhaitez-vous créer ?
            </h4>

            <button
              onClick={() => {
                setShowMobileCreateSheet(false);
                setIsCreatePostOpen(true);
              }}
              className="w-full p-3 rounded-2xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center gap-3 transition"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="text-sm text-slate-900 font-bold">Nouvelle Publication</p>
                <p className="text-[11px] text-slate-500 font-normal">Texte pur, photo galerie, vidéo ou dégradé</p>
              </div>
            </button>

            <button
              onClick={() => {
                setShowMobileCreateSheet(false);
                setIsCreateReelOpen(true);
              }}
              className="w-full p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-3 transition"
            >
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center">
                <Film className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="text-sm text-slate-900 font-bold">Nouveau Reel Vidéo</p>
                <p className="text-[11px] text-slate-500 font-normal">Publier une vidéo courte immersive</p>
              </div>
            </button>

            <button
              onClick={() => setShowMobileCreateSheet(false)}
              className="w-full py-2.5 text-xs text-slate-400 font-medium hover:text-slate-600 text-center"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* MODALS */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

      <MfaModal
        isOpen={isMfaModalOpen}
        onClose={() => setIsMfaModalOpen(false)}
      />

      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
      />

      <CreateReelModal
        isOpen={isCreateReelOpen}
        onClose={() => setIsCreateReelOpen(false)}
      />

      <SearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        onSelectMember={(u) => handleViewAuthorProfile(u.uid)}
        onSelectPost={() => handleNavigateTab('Accueil')}
      />

    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <NotificationProvider>
          <MainAppContent />
        </NotificationProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
