import React, { useState, useEffect, useRef } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  Plus,
  Trash2,
  Music,
  Send,
  X,
  ShieldCheck,
  Check,
  Film,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type { Reel, Comment } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeToReels,
  toggleLikeReel,
  subscribeToReelLikes,
  subscribeToReelComments,
  addReelComment,
  deleteReel,
} from '../../firebase/firestoreService';
import { RoleBadge } from '../common/RoleBadge';

interface ReelsViewProps {
  onOpenCreateReel: () => void;
  onOpenAuthModal?: () => void;
}

export function ReelsView({ onOpenCreateReel, onOpenAuthModal }: ReelsViewProps) {
  const { userProfile, isAdmin } = useAuth();
  const [reels, setReels] = useState<Reel[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isLiked, setIsLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Subscribe to all Reels
  useEffect(() => {
    const unsub = subscribeToReels((loadedReels) => {
      setReels(loadedReels);
    });
    return () => unsub && unsub();
  }, []);

  const currentReel = reels[currentIndex];

  // Subscribe to current reel's like status
  useEffect(() => {
    if (!currentReel || !userProfile) {
      setIsLiked(false);
      return;
    }
    setLikesCount(currentReel.likesCount || 0);

    const unsub = subscribeToReelLikes(currentReel.id, userProfile.uid, (liked) => {
      setIsLiked(liked);
    });
    return () => unsub && unsub();
  }, [currentReel?.id, userProfile?.uid]);

  // Subscribe to current reel's comments
  useEffect(() => {
    if (!currentReel || !showComments) return;
    const unsub = subscribeToReelComments(currentReel.id, (loadedComments) => {
      setComments(loadedComments);
    });
    return () => unsub && unsub();
  }, [currentReel?.id, showComments]);

  // Autoplay video on index change
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      if (isPlaying) {
        videoRef.current.play().catch(() => {
          setIsMuted(true);
        });
      }
    }
  }, [currentIndex, isPlaying]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMuted(!isMuted);
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
    }
  };

  const handleNext = () => {
    if (currentIndex < reels.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    } else {
      setCurrentIndex(reels.length - 1);
    }
  };

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!userProfile) {
      if (onOpenAuthModal) onOpenAuthModal();
      return;
    }
    if (!currentReel) return;

    const nextLiked = !isLiked;
    setIsLiked(nextLiked);
    setLikesCount((prev) => (nextLiked ? prev + 1 : Math.max(0, prev - 1)));

    if (nextLiked) {
      confetti({
        particleCount: 30,
        spread: 60,
        origin: { x: 0.85, y: 0.65 },
        colors: ['#EC4899', '#EF4444', '#F59E0B'],
      });
    }

    try {
      await toggleLikeReel(currentReel.id, userProfile.uid, isLiked);
    } catch (err) {
      console.error('Error toggling reel like:', err);
      setIsLiked(!nextLiked);
      setLikesCount((prev) => (nextLiked ? Math.max(0, prev - 1) : prev + 1));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !currentReel || !userProfile) return;

    setIsSubmittingComment(true);
    try {
      await addReelComment(currentReel.id, {
        targetId: currentReel.id,
        authorId: userProfile.uid,
        authorName: userProfile.displayName,
        authorPhoto: userProfile.photoURL,
        content: newComment.trim(),
      });
      setNewComment('');
    } catch (err) {
      console.error('Error adding reel comment:', err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentReel && navigator.clipboard) {
      navigator.clipboard.writeText(`${window.location.origin}/#reel-${currentReel.id}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleDeleteReel = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentReel) return;
    if (!window.confirm('Voulez-vous supprimer ce Reel ?')) return;

    try {
      await deleteReel(currentReel.id, currentReel.authorId);
      if (currentIndex > 0) setCurrentIndex((prev) => prev - 1);
    } catch (err) {
      console.error('Error deleting reel:', err);
    }
  };

  const canDeleteCurrent =
    isAdmin || (userProfile && currentReel && userProfile.uid === currentReel.authorId);

  if (reels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 min-h-[500px] text-center">
        <div className="w-16 h-16 rounded-3xl bg-rose-50 text-rose-500 flex items-center justify-center mb-4">
          <Film className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 mb-1">Aucun Reel pour le moment</h3>
        <p className="text-xs text-slate-500 max-w-sm mb-6">
          Soyez le premier créateur à publier une vidéo verticale sur AgoraLink !
        </p>
        <button
          onClick={onOpenCreateReel}
          className="px-5 py-2.5 bg-gradient-to-r from-rose-500 to-indigo-600 text-white text-xs font-semibold rounded-xl shadow-md transition hover:opacity-95"
        >
          Créer un Reel
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-sm md:max-w-md mx-auto h-[calc(100vh-8rem)] md:h-[680px] bg-black rounded-3xl overflow-hidden shadow-2xl flex items-center justify-center select-none">
      
      {/* VIDEO CONTAINER */}
      <div className="relative w-full h-full cursor-pointer" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={currentReel.videoUrl}
          playsInline
          loop
          autoPlay
          muted={isMuted}
          className="w-full h-full object-cover"
        />

        {/* PLAY / PAUSE OVERLAY ON TOGGLE */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
            <div className="w-16 h-16 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-xs">
              <Play className="w-8 h-8 ml-1" />
            </div>
          </div>
        )}

        {/* TOP CONTROLS (Mute / Sound / Next-Prev counters) */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-20 pointer-events-auto">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full">
              Reel {currentIndex + 1} / {reels.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="p-2 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition"
              title={isMuted ? 'Activer le son' : 'Couper le son'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenCreateReel();
              }}
              className="px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-xs flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouveau</span>
            </button>
          </div>
        </div>

        {/* BOTTOM METADATA OVERLAY (CREATOR, TITLE, CAPTION, SOUND) */}
        <div className="absolute bottom-4 left-4 right-16 z-20 pointer-events-auto text-white">
          <div className="flex items-center gap-2.5 mb-2">
            <img
              src={currentReel.authorPhoto || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
              alt={currentReel.authorName}
              className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-xs"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold tracking-tight drop-shadow-sm">
                  {currentReel.authorName}
                </span>
                <RoleBadge role={currentReel.authorRole} size="sm" />
              </div>
            </div>
          </div>

          <h4 className="text-sm font-semibold text-white drop-shadow-md line-clamp-1 mb-1">
            {currentReel.title}
          </h4>

          {currentReel.caption && (
            <p className="text-xs text-white/90 drop-shadow-sm line-clamp-2 mb-2 font-normal">
              {currentReel.caption}
            </p>
          )}

          {/* SOUND TRACK */}
          <div className="flex items-center gap-2 text-xs text-white/80 bg-black/30 backdrop-blur-sm px-2.5 py-1 rounded-full w-fit">
            <Music className="w-3 h-3 text-rose-400 animate-spin" />
            <span className="text-[11px] truncate max-w-[180px]">
              {currentReel.soundTitle || 'Piste audio originale'}
            </span>
          </div>
        </div>

        {/* RIGHT ACTION COLUMN */}
        <div className="absolute right-3 bottom-12 z-20 flex flex-col items-center gap-4 text-white pointer-events-auto">
          
          {/* LIKE BUTTON */}
          <button
            onClick={handleLike}
            className="flex flex-col items-center gap-1 group"
          >
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center transition backdrop-blur-md ${
                isLiked ? 'bg-rose-500/90 text-white' : 'bg-black/40 text-white hover:bg-black/60'
              }`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
            </div>
            <span className="text-[11px] font-bold drop-shadow-sm tabular-nums">
              {likesCount}
            </span>
          </button>

          {/* COMMENTS BUTTON */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowComments(!showComments);
            }}
            className="flex flex-col items-center gap-1"
          >
            <div className="w-11 h-11 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md transition">
              <MessageCircle className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-bold drop-shadow-sm tabular-nums">
              {comments.length > 0 ? comments.length : currentReel.commentsCount || 0}
            </span>
          </button>

          {/* SHARE BUTTON */}
          <button
            onClick={handleShare}
            className="flex flex-col items-center gap-1"
            title="Partager"
          >
            <div className="w-11 h-11 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md transition">
              {copiedLink ? <Check className="w-5 h-5 text-emerald-400" /> : <Share2 className="w-5 h-5" />}
            </div>
            <span className="text-[10px] drop-shadow-sm">
              {copiedLink ? 'Copié' : 'Partager'}
            </span>
          </button>

          {/* ADMIN OR AUTHOR DELETE */}
          {canDeleteCurrent && (
            <button
              onClick={handleDeleteReel}
              className="w-11 h-11 rounded-full bg-rose-600/80 hover:bg-rose-600 text-white flex items-center justify-center backdrop-blur-md transition"
              title="Supprimer ce Reel"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}

          {/* NAVIGATION BUTTONS */}
          <div className="flex flex-col gap-1.5 pt-2 border-t border-white/20">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              className="w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition"
              title="Précédent"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              className="w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition"
              title="Suivant"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

        </div>

      </div>

      {/* COMMENTS DRAWER */}
      {showComments && (
        <div className="absolute inset-x-0 bottom-0 top-1/3 bg-white/95 backdrop-blur-md rounded-t-3xl z-30 flex flex-col p-4 animate-slide-up shadow-2xl text-slate-800">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <span className="text-xs font-bold text-slate-900">
              Commentaires ({comments.length})
            </span>
            <button
              onClick={() => setShowComments(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-3">
            {comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5 text-xs">
                <img
                  src={c.authorPhoto}
                  alt={c.authorName}
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 bg-slate-100/80 p-2.5 rounded-2xl">
                  <span className="font-bold text-slate-900 block">{c.authorName}</span>
                  <p className="text-slate-700 mt-0.5">{c.content}</p>
                </div>
              </div>
            ))}
            {comments.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">
                Aucun commentaire. Soyez le premier à réagir !
              </p>
            )}
          </div>

          <form onSubmit={handleAddComment} className="pt-2 border-t border-slate-200 flex gap-2">
            <input
              type="text"
              placeholder="Ajouter un commentaire..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="flex-1 px-3 py-2 text-xs bg-slate-100 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <button
              type="submit"
              disabled={isSubmittingComment || !newComment.trim()}
              className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

    </div>
  );
}
