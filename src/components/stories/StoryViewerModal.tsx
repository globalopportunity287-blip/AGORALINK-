import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Heart,
  ChevronLeft,
  ChevronRight,
  Eye,
  Smile,
  Trash2,
  Clock,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type { Story, StoryViewer, UserProfile } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import {
  getOrCreateConversation,
  sendMessage,
  recordStoryView,
  reactToStory,
  deleteStory,
} from '../../firebase/firestoreService';

interface StoryViewerModalProps {
  stories: Story[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onStoryDeleted?: () => void;
}

export function StoryViewerModal({
  stories,
  initialIndex,
  isOpen,
  onClose,
  onStoryDeleted,
}: StoryViewerModalProps) {
  const { userProfile, isAdmin } = useAuth();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replySentSuccess, setReplySentSuccess] = useState(false);
  const [showViewersModal, setShowViewersModal] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState<string | null>(null);

  const duration = 5000; // 5 seconds per story
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressRef = useRef(0);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const quickReactions = ['👍', '❤️', '😂', '😮', '😢', '🔥', '👏', '🎉'];

  useEffect(() => {
    setCurrentIndex(initialIndex);
    progressRef.current = 0;
    setProgress(0);
  }, [initialIndex, isOpen]);

  const currentStory = stories[currentIndex];
  const isOwner = userProfile && currentStory && userProfile.uid === currentStory.authorId;

  // Record view automatically when a member views another's story
  useEffect(() => {
    if (!isOpen || !currentStory || !userProfile || isOwner) return;

    recordStoryView(currentStory.id, {
      uid: userProfile.uid,
      displayName: userProfile.displayName,
      photoURL: userProfile.photoURL,
      viewedAt: new Date().toISOString(),
    }).catch((err) => console.warn('Could not record view:', err));
  }, [isOpen, currentStory?.id, userProfile?.uid, isOwner]);

  // Automated progress bar timer
  useEffect(() => {
    if (!isOpen || isPaused || showViewersModal || stories.length === 0) return;

    const intervalTime = 50;
    const step = (intervalTime / duration) * 100;

    const timer = setInterval(() => {
      const nextProgress = progressRef.current + step;
      if (nextProgress >= 100) {
        progressRef.current = 0;
        setProgress(0);
        if (currentIndex < stories.length - 1) {
          setCurrentIndex((c) => c + 1);
        } else {
          onCloseRef.current();
        }
      } else {
        progressRef.current = nextProgress;
        setProgress(nextProgress);
      }
    }, intervalTime);

    return () => clearInterval(timer);
  }, [isOpen, currentIndex, isPaused, showViewersModal, stories.length]);

  if (!isOpen || stories.length === 0 || !currentStory) return null;

  const handleNext = () => {
    progressRef.current = 0;
    setProgress(0);
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      progressRef.current = 0;
      setProgress(0);
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleEmojiReaction = async (emoji: string) => {
    if (!userProfile) return;
    setFloatingReaction(emoji);
    setTimeout(() => setFloatingReaction(null), 1200);

    if (emoji === '❤️' || emoji === '🎉') {
      confetti({ particleCount: 25, spread: 60, origin: { y: 0.8 } });
    }

    try {
      await reactToStory(currentStory.id, userProfile.uid, emoji);
    } catch (err) {
      console.warn('Error reacting to story:', err);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !userProfile || !currentStory) return;

    setIsSendingReply(true);
    try {
      const targetUserMock: UserProfile = {
        uid: currentStory.authorId,
        displayName: currentStory.authorName,
        photoURL: currentStory.authorPhoto,
        email: '',
        role: 'member',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        reelsCount: 0,
        status: 'active',
        createdAt: '',
        updatedAt: '',
      };

      const convId = await getOrCreateConversation(userProfile, targetUserMock);
      await sendMessage(
        convId,
        {
          conversationId: convId,
          senderId: userProfile.uid,
          senderName: userProfile.displayName,
          senderPhoto: userProfile.photoURL,
          text: `En réponse à votre story : « ${replyText.trim()} »`,
        },
        currentStory.authorId
      );

      setReplyText('');
      setReplySentSuccess(true);
      setTimeout(() => setReplySentSuccess(false), 2500);
    } catch (err) {
      console.error('Error sending story reply:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleDeleteStory = async () => {
    if (!window.confirm('Supprimer cette story ?')) return;
    try {
      await deleteStory(currentStory.id);
      if (onStoryDeleted) onStoryDeleted();
      handleNext();
    } catch (err) {
      console.error('Error deleting story:', err);
    }
  };

  const viewersList = currentStory.viewers || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md animate-fade-in select-none">
      
      {/* DESKTOP NAV ARROWS */}
      <button
        onClick={handlePrev}
        className="hidden md:flex absolute left-8 p-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition z-30"
        aria-label="Story précédente"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      <button
        onClick={handleNext}
        className="hidden md:flex absolute right-8 p-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition z-30"
        aria-label="Story suivante"
      >
        <ChevronRight className="w-6 h-6" />
      </button>

      {/* STORY CONTAINER (9:16 RATIO) */}
      <div
        className="relative w-full max-w-sm h-full max-h-[780px] bg-slate-900 md:rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between"
        onMouseDown={() => setIsPaused(true)}
        onMouseUp={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
      >
        
        {/* TOP PROGRESS BARS */}
        <div className="absolute top-3 inset-x-3 z-30 flex gap-1.5">
          {stories.map((s, idx) => (
            <div
              key={s.id}
              className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
            >
              <div
                className="h-full bg-white transition-all duration-75"
                style={{
                  width:
                    idx < currentIndex
                      ? '100%'
                      : idx === currentIndex
                      ? `${progress}%`
                      : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* AUTHOR HEADER */}
        <div className="absolute top-7 inset-x-4 z-30 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5">
            <div className="p-0.5 rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600">
              <img
                src={currentStory.authorPhoto}
                alt={currentStory.authorName}
                className="w-9 h-9 rounded-full object-cover border-2 border-white"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <span className="text-xs font-bold block drop-shadow-md">
                {currentStory.authorName}
              </span>
              <span className="text-[10px] text-white/80 flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" />
                <span>Story active (24h)</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(isOwner || isAdmin) && (
              <button
                onClick={handleDeleteStory}
                className="p-1.5 rounded-full bg-black/40 hover:bg-rose-600/80 text-white backdrop-blur-md transition"
                title="Supprimer la story"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-md transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CLICK REGIONS (LEFT PREV, RIGHT NEXT) */}
        <div
          onClick={handlePrev}
          className="absolute inset-y-16 left-0 w-1/3 z-20 cursor-pointer"
        />
        <div
          onClick={handleNext}
          className="absolute inset-y-16 right-0 w-2/3 z-20 cursor-pointer"
        />

        {/* FLOATING EMOJI ANIMATION */}
        {floatingReaction && (
          <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none animate-bounce">
            <span className="text-7xl drop-shadow-lg">{floatingReaction}</span>
          </div>
        )}

        {/* STORY CONTENT BODY */}
        <div className="relative flex-1 flex items-center justify-center overflow-hidden">
          {currentStory.type === 'text' ? (
            <div
              className={`w-full h-full bg-gradient-to-br ${
                currentStory.gradient || 'from-blue-600 to-indigo-700'
              } flex items-center justify-center p-8 text-center text-white`}
            >
              <p className="text-xl sm:text-2xl font-black leading-relaxed max-w-xs drop-shadow-md whitespace-pre-line">
                {currentStory.content}
              </p>
            </div>
          ) : currentStory.type === 'video' ? (
            <div className="w-full h-full bg-black flex items-center justify-center relative">
              <video
                ref={videoRef}
                src={currentStory.mediaUrl}
                autoPlay
                loop
                playsInline
                className="w-full h-full object-cover"
              />
              {currentStory.content && (
                <div className="absolute inset-x-0 bottom-24 p-4 bg-gradient-to-t from-black/90 via-black/40 to-transparent text-white text-center font-bold text-sm">
                  {currentStory.content}
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-full bg-black flex items-center justify-center relative">
              <img
                src={currentStory.mediaUrl}
                alt="Story"
                className="w-full h-full object-cover"
              />
              {currentStory.content && (
                <div className="absolute inset-x-0 bottom-24 p-4 bg-gradient-to-t from-black/90 via-black/40 to-transparent text-white text-center font-bold text-sm">
                  {currentStory.content}
                </div>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM SECTION: EITHER OWNER VIEWERS SHEET OR VISITOR REACTION/REPLY BAR */}
        <div className="p-3 bg-black/75 backdrop-blur-md z-30 space-y-2">
          
          {isOwner ? (
            /* OWNER CONTROLS: SEE VIEWERS */
            <div className="flex items-center justify-between py-1">
              <button
                type="button"
                onClick={() => {
                  setIsPaused(true);
                  setShowViewersModal(true);
                }}
                className="flex items-center gap-2 text-xs font-bold text-white hover:text-blue-300 transition px-3 py-1.5 rounded-full bg-white/20"
              >
                <Eye className="w-4 h-4 text-blue-400" />
                <span>
                  Vu par {viewersList.length} personne{viewersList.length > 1 ? 's' : ''}
                </span>
              </button>

              <span className="text-[11px] text-white/70">Votre story</span>
            </div>
          ) : (
            /* VISITOR ACTIONS: QUICK REACTIONS & DIRECT MESSAGE */
            <>
              {/* QUICK REACTION EMOJIS */}
              <div className="flex items-center justify-between px-1">
                {quickReactions.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleEmojiReaction(emoji)}
                    className="text-2xl hover:scale-130 active:scale-95 transition-transform"
                    title={`Réagir ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* DIRECT MESSAGE INPUT */}
              {replySentSuccess ? (
                <div className="py-2 text-center text-xs font-bold text-emerald-400 animate-fade-in">
                  ✓ Message envoyé en privé à {currentStory.authorName} !
                </div>
              ) : (
                <form onSubmit={handleSendReply} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder={`Répondre à ${currentStory.authorName.split(' ')[0]}...`}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onFocus={() => setIsPaused(true)}
                    onBlur={() => setIsPaused(false)}
                    className="flex-1 px-4 py-2 text-xs bg-white/20 text-white placeholder-white/60 rounded-full focus:bg-white/30 focus:outline-none border border-white/20"
                  />
                  <button
                    type="submit"
                    disabled={isSendingReply || !replyText.trim()}
                    className="p-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white transition disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              )}
            </>
          )}

        </div>

        {/* VIEWERS BOTTOM SHEET (FOR STORY OWNER) */}
        {showViewersModal && (
          <div className="absolute inset-x-0 bottom-0 top-1/3 bg-slate-900/95 backdrop-blur-xl rounded-t-3xl p-5 z-50 text-white animate-slide-up flex flex-col justify-between">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-400" />
                <h4 className="text-sm font-bold">Spectateurs ({viewersList.length})</h4>
              </div>
              <button
                onClick={() => {
                  setShowViewersModal(false);
                  setIsPaused(false);
                }}
                className="p-1 rounded-full text-white/60 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-2.5">
              {viewersList.map((viewer) => (
                <div key={viewer.uid} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={viewer.photoURL}
                      alt={viewer.displayName}
                      className="w-8 h-8 rounded-full object-cover border border-white/20"
                    />
                    <span className="text-xs font-semibold">{viewer.displayName}</span>
                  </div>
                  <span className="text-[10px] text-white/50">
                    {new Date(viewer.viewedAt).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}

              {viewersList.length === 0 && (
                <div className="py-12 text-center text-xs text-white/50">
                  Aucun spectateur pour le moment.
                </div>
              )}
            </div>

            <button
              onClick={() => {
                setShowViewersModal(false);
                setIsPaused(false);
              }}
              className="w-full py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-semibold text-center"
            >
              Fermer
            </button>
          </div>
        )}

      </div>

    </div>
  );
}
