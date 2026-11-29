import React, { useState, useEffect } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  MoreHorizontal,
  Send,
  Trash2,
  Flag,
  ShieldAlert,
  Check,
  CornerDownRight,
  ThumbsUp,
  Repeat,
  Edit3,
  Globe,
  Users,
  Lock,
  Megaphone,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type { Post, Comment, ReactionType } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import {
  togglePostReaction,
  subscribeToComments,
  addComment,
  addCommentReply,
  likeComment,
  deletePublication,
  flagPublication,
  toggleFavorite,
} from '../../firebase/firestoreService';
import { RoleBadge } from '../common/RoleBadge';
import { ReactionPicker, REACTION_CONFIG } from './ReactionPicker';
import { SharePostModal } from './SharePostModal';
import { EditPostModal } from './EditPostModal';

interface PostCardProps {
  post: Post;
  isFavorited?: boolean;
  onPostDeleted?: (postId: string) => void;
  onOpenAuthModal?: () => void;
  onViewAuthorProfile?: (authorId: string) => void;
}

export function PostCard({
  post,
  isFavorited = false,
  onPostDeleted,
  onOpenAuthModal,
  onViewAuthorProfile,
}: PostCardProps) {
  const { userProfile, isAdmin } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyingToCommentId, setReplyingToCommentId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [favorited, setFavorited] = useState(isFavorited);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isFlagged, setIsFlagged] = useState(post.isFlagged || false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const canDelete = isAdmin || (userProfile && userProfile.uid === post.authorId);
  const canEdit = isAdmin || (userProfile && userProfile.uid === post.authorId);

  // Current user's reaction if any
  const currentReaction: ReactionType | undefined =
    userProfile && post.reactions ? post.reactions[userProfile.uid] : undefined;

  useEffect(() => {
    setIsFlagged(post.isFlagged || false);
  }, [post.isFlagged]);

  useEffect(() => {
    setFavorited(isFavorited);
  }, [isFavorited]);

  // Subscribe to comments
  useEffect(() => {
    if (!showComments) return;
    const unsub = subscribeToComments(post.id, (loadedComments) => {
      setComments(loadedComments);
    });
    return () => unsub && unsub();
  }, [post.id, showComments]);

  // Reaction handler
  const handleSelectReaction = async (type: ReactionType) => {
    if (!userProfile) {
      if (onOpenAuthModal) onOpenAuthModal();
      return;
    }

    // Festive confetti for love and care
    if (type === 'love' || type === 'care') {
      confetti({
        particleCount: 20,
        spread: 50,
        colors: ['#EC4899', '#EF4444', '#F59E0B'],
      });
    }

    try {
      await togglePostReaction(post.id, userProfile, type);
    } catch (err) {
      console.error('Error toggling reaction:', err);
    }
  };

  const handleQuickToggleLike = async () => {
    if (!userProfile) {
      if (onOpenAuthModal) onOpenAuthModal();
      return;
    }
    // If user already has a reaction, toggle it off; otherwise default to 'like'
    const targetType: ReactionType = currentReaction || 'like';
    await handleSelectReaction(targetType);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !userProfile) return;

    setIsSubmittingComment(true);
    try {
      await addComment(post.id, {
        targetId: post.id,
        authorId: userProfile.uid,
        authorName: userProfile.displayName,
        authorPhoto: userProfile.photoURL,
        content: commentText.trim(),
      });
      setCommentText('');
    } catch (err) {
      console.error('Error adding comment:', err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleAddReply = async (parentCommentId: string) => {
    if (!replyText.trim() || !userProfile) return;

    setIsSubmittingComment(true);
    try {
      await addCommentReply(post.id, parentCommentId, {
        targetId: post.id,
        parentCommentId,
        authorId: userProfile.uid,
        authorName: userProfile.displayName,
        authorPhoto: userProfile.photoURL,
        content: replyText.trim(),
      });
      setReplyText('');
      setReplyingToCommentId(null);
    } catch (err) {
      console.error('Error adding reply:', err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleLikeComment = async (commentId: string, currentLikedCount?: number) => {
    if (!userProfile) return;
    try {
      await likeComment(post.id, commentId, userProfile.uid, false);
    } catch (err) {
      console.error('Error liking comment:', err);
    }
  };

  const handleToggleFavorite = async () => {
    if (!userProfile) {
      if (onOpenAuthModal) onOpenAuthModal();
      return;
    }
    const nextFav = !favorited;
    setFavorited(nextFav);
    try {
      await toggleFavorite(userProfile.uid, post.id, favorited);
    } catch (err) {
      setFavorited(!nextFav);
    }
  };

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`${window.location.origin}/#post-${post.id}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Voulez-vous supprimer définitivement cette publication ?')) return;
    try {
      await deletePublication(post.id, post.authorId);
      if (onPostDeleted) onPostDeleted(post.id);
    } catch (err) {
      console.error('Error deleting post:', err);
    }
  };

  const handleToggleFlag = async () => {
    const nextFlag = !isFlagged;
    setIsFlagged(nextFlag);
    try {
      await flagPublication(post.id, nextFlag);
    } catch (err) {
      setIsFlagged(!nextFlag);
    }
    setShowMenu(false);
  };

  const formatRelativeTime = (isoString?: string) => {
    if (!isoString) return "À l'instant";
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "À l'instant";
    if (diffMins < 60) return `${diffMins} min`;
    if (diffHours < 24) return `${diffHours} h`;
    return `${diffDays} j`;
  };

  // Group top-level comments and replies
  const topLevelComments = comments.filter((c) => !c.parentCommentId);
  const repliesByParentId: Record<string, Comment[]> = {};
  comments.forEach((c) => {
    if (c.parentCommentId) {
      if (!repliesByParentId[c.parentCommentId]) {
        repliesByParentId[c.parentCommentId] = [];
      }
      repliesByParentId[c.parentCommentId].push(c);
    }
  });

  // Calculate distinct reactions summary
  const reactionCounts = post.reactionsCount || {};
  const activeReactionEmojis = (Object.keys(reactionCounts) as ReactionType[])
    .filter((k) => (reactionCounts[k] || 0) > 0)
    .map((k) => REACTION_CONFIG[k]?.emoji || '👍');

  const totalReactionsCount = post.likesCount || 0;

  return (
    <article className="bg-white rounded-3xl border border-slate-200/90 shadow-xs hover:border-slate-300 transition duration-200 overflow-hidden">
      
      {/* OFFICIAL ANNOUNCEMENT BANNER */}
      {post.isAnnouncement && (
        <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-600 px-4 py-2.5 text-white flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-white animate-pulse" />
            <span className="text-xs font-bold tracking-tight">Annonce Officielle AgoraLink</span>
          </div>
          {post.announcementPriority && (
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white font-mono">
              {post.announcementPriority}
            </span>
          )}
        </div>
      )}

      {/* CARD HEADER */}
      <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
        <div
          onClick={() => onViewAuthorProfile && onViewAuthorProfile(post.authorId)}
          className="flex items-center gap-3 min-w-0 cursor-pointer group"
        >
          <div className="relative">
            <img
              src={post.authorPhoto || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
              alt={post.authorName}
              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0 group-hover:ring-2 group-hover:ring-blue-500 transition"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-bold text-slate-900 truncate group-hover:text-blue-600 transition">
                {post.authorName}
              </span>
              <RoleBadge role={post.authorRole} size="sm" />
              {isFlagged && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" />
                  Signalé
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
              <span>{formatRelativeTime(post.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="flex items-center gap-1" title={post.privacy || 'public'}>
                {post.privacy === 'only_me' ? (
                  <>
                    <Lock className="w-3 h-3 text-slate-400" />
                    <span>Moi uniquement</span>
                  </>
                ) : post.privacy === 'friends' ? (
                  <>
                    <Users className="w-3 h-3 text-slate-400" />
                    <span>Amis</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3 h-3 text-slate-400" />
                    <span>Public</span>
                  </>
                )}
              </span>
              {post.isEdited && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[11px] text-slate-400 font-medium">Modifié</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* OPTIONS MENU */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMenu(!showMenu)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Options"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {showMenu && (
            <div className="absolute right-0 top-8 z-20 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 text-xs animate-fade-in">
              {canEdit && (
                <button
                  onClick={() => {
                    setIsEditModalOpen(true);
                    setShowMenu(false);
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Edit3 className="w-4 h-4 text-blue-600" />
                  <span>Modifier la publication</span>
                </button>
              )}

              <button
                onClick={() => {
                  setIsShareModalOpen(true);
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Repeat className="w-4 h-4 text-blue-600" />
                <span>Partager sur mon profil</span>
              </button>

              <button
                onClick={() => {
                  handleCopyLink();
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Share2 className="w-4 h-4 text-slate-400" />
                <span>Copier le lien</span>
              </button>

              <button
                onClick={handleToggleFlag}
                className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Flag className="w-4 h-4 text-amber-500" />
                <span>{isFlagged ? 'Retirer signalement' : 'Signaler le post'}</span>
              </button>

              {canDelete && (
                <button
                  onClick={handleDelete}
                  className="w-full px-3 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 font-semibold"
                >
                  <Trash2 className="w-4 h-4 text-rose-500" />
                  <span>Supprimer la publication</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* POST CONTENT / FACEBOOK COLORED GRADIENT STATUS */}
      {post.bgGradient && !post.mediaUrl ? (
        <div
          className={`w-full bg-gradient-to-br ${post.bgGradient} p-8 my-1 flex items-center justify-center text-center text-white min-h-[220px] sm:min-h-[260px] shadow-inner select-text`}
        >
          <p className="text-xl sm:text-2xl font-black leading-relaxed max-w-lg drop-shadow-md whitespace-pre-line">
            {post.content}
          </p>
        </div>
      ) : (
        <div className="px-4 sm:px-5 pb-3">
          <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
            {post.content}
          </p>

          {/* TAGS */}
          {post.tags && post.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EMBEDDED SHARED POST (IF THIS POST IS A REPOST) */}
      {post.sharedPost && (
        <div className="mx-4 sm:mx-5 mb-3 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
          <div className="flex items-center gap-2">
            <img
              src={post.sharedPost.authorPhoto}
              alt={post.sharedPost.authorName}
              className="w-7 h-7 rounded-full object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                {post.sharedPost.authorName}
              </span>
              <span className="text-[10px] text-slate-400">
                {formatRelativeTime(post.sharedPost.createdAt)}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-700 leading-relaxed">
            {post.sharedPost.content}
          </p>

          {post.sharedPost.mediaUrl && (
            <div className="rounded-xl overflow-hidden max-h-56 mt-2 border border-slate-200 bg-black">
              {post.sharedPost.mediaType === 'video' ? (
                <video
                  src={post.sharedPost.mediaUrl}
                  controls
                  playsInline
                  className="w-full max-h-56"
                />
              ) : (
                <img
                  src={post.sharedPost.mediaUrl}
                  alt="Shared media"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* MEDIA DISPLAY: PHOTO OR VIDEO */}
      {post.mediaUrl && (
        <div className="relative w-full bg-black border-y border-slate-100 overflow-hidden max-h-[500px] flex items-center justify-center">
          {post.mediaType === 'video' ? (
            <video
              src={post.mediaUrl}
              controls
              playsInline
              className="w-full max-h-[500px]"
            />
          ) : (
            <img
              src={post.mediaUrl}
              alt="Média"
              className="w-full h-auto object-contain max-h-[500px]"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      )}

      {/* FACEBOOK STYLE REACTIONS AND STATS SUMMARY BAR */}
      <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs text-slate-500 border-b border-slate-100">
        
        {/* REACTION EMOJIS & TOTAL COUNT */}
        <div className="flex items-center gap-1.5">
          {activeReactionEmojis.length > 0 ? (
            <div className="flex -space-x-1 items-center">
              {activeReactionEmojis.slice(0, 3).map((emoji, idx) => (
                <span
                  key={idx}
                  className="w-5 h-5 rounded-full bg-white shadow-xs flex items-center justify-center text-xs border border-white"
                >
                  {emoji}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-slate-400">👍</span>
          )}
          <span className="font-semibold text-slate-700 tabular-nums ml-1">
            {totalReactionsCount}
          </span>
        </div>

        {/* COMMENTS & SHARES COUNTERS */}
        <div className="flex items-center gap-3 text-slate-400">
          <span>{comments.length > 0 ? comments.length : post.commentsCount} commentaires</span>
          <span>·</span>
          <span>{post.sharesCount || 0} partages</span>
        </div>
      </div>

      {/* ACTION BUTTONS (REACTION PICKER, COMMENT, SHARE, FAVORITE) */}
      <div className="px-3 sm:px-4 py-1.5 flex items-center justify-between">
        
        {/* 1. FACEBOOK MULTI-REACTIONS PICKER BUTTON */}
        <ReactionPicker
          currentReaction={currentReaction}
          onSelectReaction={handleSelectReaction}
          onQuickToggle={handleQuickToggleLike}
        />

        {/* 2. COMMENT BUTTON */}
        <button
          type="button"
          onClick={() => setShowComments(!showComments)}
          className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl transition ${
            showComments ? 'text-blue-600 bg-blue-50' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-slate-400" />
          <span>Commenter</span>
        </button>

        {/* 3. SHARE ON PROFILE BUTTON */}
        <button
          type="button"
          onClick={() => setIsShareModalOpen(true)}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition"
        >
          <Repeat className="w-4 h-4 text-slate-400" />
          <span>Partager</span>
        </button>

        {/* 4. BOOKMARK BUTTON */}
        <button
          type="button"
          onClick={handleToggleFavorite}
          className={`p-1.5 rounded-xl transition ${
            favorited ? 'text-amber-500 bg-amber-50' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Enregistrer"
        >
          <Bookmark className={`w-4 h-4 ${favorited ? 'fill-amber-500' : ''}`} />
        </button>
      </div>

      {/* THREADED COMMENTS SECTION */}
      {showComments && (
        <div className="bg-slate-50/70 p-4 border-t border-slate-100 space-y-3.5 animate-fade-in">
          
          {/* INPUT FOR NEW TOP-LEVEL COMMENT */}
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <img
              src={userProfile?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
              alt="Vous"
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
              referrerPolicy="no-referrer"
            />
            <input
              type="text"
              placeholder="Écrire un commentaire..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="flex-1 px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs"
            />
            <button
              type="submit"
              disabled={isSubmittingComment || !commentText.trim()}
              className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-xs transition disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* LIST OF COMMENTS WITH NESTED REPLIES */}
          <div className="space-y-3 pt-1 max-h-80 overflow-y-auto no-scrollbar">
            {topLevelComments.map((comm) => {
              const replies = repliesByParentId[comm.id] || [];
              const isReplying = replyingToCommentId === comm.id;

              return (
                <div key={comm.id} className="space-y-2">
                  
                  {/* TOP LEVEL COMMENT */}
                  <div className="flex items-start gap-2.5 text-xs">
                    <img
                      src={comm.authorPhoto}
                      alt={comm.authorName}
                      className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
                      referrerPolicy="no-referrer"
                    />
                    <div className="flex-1">
                      <div className="bg-white p-2.5 px-3 rounded-2xl border border-slate-200/80 shadow-2xs">
                        <span className="font-bold text-slate-900 block">{comm.authorName}</span>
                        <p className="text-slate-700 mt-0.5">{comm.content}</p>
                      </div>

                      {/* COMMENT SUB-ACTIONS (AIMER, RÉPONDRE, TIMESTAMP) */}
                      <div className="flex items-center gap-3 mt-1 ml-2 text-[11px] text-slate-500 font-medium">
                        <button
                          onClick={() => handleLikeComment(comm.id, comm.likesCount)}
                          className="hover:text-blue-600 flex items-center gap-1"
                        >
                          <span>J'aime</span>
                          {(comm.likesCount || 0) > 0 && (
                            <span className="font-bold text-blue-600 tabular-nums">
                              {comm.likesCount}
                            </span>
                          )}
                        </button>
                        <span>·</span>
                        <button
                          onClick={() => {
                            setReplyingToCommentId(isReplying ? null : comm.id);
                            setReplyText(`@${comm.authorName.split(' ')[0]} `);
                          }}
                          className="hover:text-blue-600"
                        >
                          Répondre
                        </button>
                        <span>·</span>
                        <span className="text-[10px] text-slate-400">
                          {formatRelativeTime(comm.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* NESTED REPLIES */}
                  {replies.length > 0 && (
                    <div className="ml-9 space-y-2 border-l-2 border-slate-200 pl-3">
                      {replies.map((rep) => (
                        <div key={rep.id} className="flex items-start gap-2 text-xs">
                          <img
                            src={rep.authorPhoto}
                            alt={rep.authorName}
                            className="w-6 h-6 rounded-full object-cover shrink-0 mt-0.5"
                            referrerPolicy="no-referrer"
                          />
                          <div className="flex-1">
                            <div className="bg-white p-2 px-3 rounded-2xl border border-slate-200/80 shadow-2xs">
                              <span className="font-bold text-slate-900 block text-[11px]">
                                {rep.authorName}
                              </span>
                              <p className="text-slate-700 text-xs mt-0.5">{rep.content}</p>
                            </div>
                            <span className="text-[10px] text-slate-400 ml-2 mt-0.5 block">
                              {formatRelativeTime(rep.createdAt)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* INLINE REPLY INPUT */}
                  {isReplying && (
                    <div className="ml-9 pt-1 flex items-center gap-2">
                      <CornerDownRight className="w-4 h-4 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        autoFocus
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={`Répondre à ${comm.authorName}...`}
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                      <button
                        onClick={() => handleAddReply(comm.id)}
                        disabled={isSubmittingComment || !replyText.trim()}
                        className="px-3 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-full shadow-2xs"
                      >
                        Envoyer
                      </button>
                    </div>
                  )}

                </div>
              );
            })}

            {topLevelComments.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-4">
                Soyez le premier à commenter cette publication !
              </p>
            )}
          </div>

        </div>
      )}

      {/* SHARE MODAL */}
      <SharePostModal
        post={post}
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
      />

      {/* EDIT POST MODAL */}
      <EditPostModal
        post={post}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
      />

    </article>
  );
}
