import React, { useState, useEffect, useRef } from 'react';
import { X, Send, Heart, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { Story, UserProfile } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import { getOrCreateConversation, sendMessage } from '../../firebase/firestoreService';

interface StoryViewerModalProps {
  stories: Story[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
}

export function StoryViewerModal({
  stories,
  initialIndex,
  isOpen,
  onClose,
}: StoryViewerModalProps) {
  const { userProfile } = useAuth();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replySentSuccess, setReplySentSuccess] = useState(false);

  const duration = 5000; // 5 seconds per story

  useEffect(() => {
    setCurrentIndex(initialIndex);
    setProgress(0);
  }, [initialIndex, isOpen]);

  // Automated progress bar timer
  useEffect(() => {
    if (!isOpen || isPaused) return;

    const intervalTime = 50;
    const step = (intervalTime / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (currentIndex < stories.length - 1) {
            setCurrentIndex((c) => c + 1);
            return 0;
          } else {
            onClose();
            return 100;
          }
        }
        return prev + step;
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [isOpen, currentIndex, isPaused, stories.length]);

  if (!isOpen || stories.length === 0) return null;

  const currentStory = stories[currentIndex];

  const handleNext = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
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
      setTimeout(() => setReplySentSuccess(false), 2000);
    } catch (err) {
      console.error('Error sending story reply:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md animate-fade-in select-none">
      
      {/* DESKTOP NAV ARROWS */}
      <button
        onClick={handlePrev}
        className="hidden md:flex absolute left-8 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition z-30"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>
      <button
        onClick={handleNext}
        className="hidden md:flex absolute right-8 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition z-30"
      >
        <ChevronRight className="w-6 h-6" />
      </button>

      {/* STORY CONTAINER (9:16 RATIO) */}
      <div
        className="relative w-full max-w-sm h-full max-h-[750px] bg-slate-900 md:rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between"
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
            <img
              src={currentStory.authorPhoto}
              alt={currentStory.authorName}
              className="w-9 h-9 rounded-full object-cover border-2 border-white/80"
              referrerPolicy="no-referrer"
            />
            <div>
              <span className="text-xs font-bold block drop-shadow-xs">
                {currentStory.authorName}
              </span>
              <span className="text-[10px] text-white/80">Story 24h</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* CLICK REGIONS (LEFT TO PREV, RIGHT TO NEXT) */}
        <div
          onClick={handlePrev}
          className="absolute inset-y-16 left-0 w-1/3 z-20 cursor-pointer"
        />
        <div
          onClick={handleNext}
          className="absolute inset-y-16 right-0 w-2/3 z-20 cursor-pointer"
        />

        {/* STORY CONTENT BODY */}
        <div className="relative flex-1 flex items-center justify-center">
          {currentStory.type === 'text' ? (
            <div
              className={`w-full h-full bg-gradient-to-br ${currentStory.gradient || 'from-blue-600 to-indigo-700'} flex items-center justify-center p-8 text-center text-white`}
            >
              <p className="text-xl md:text-2xl font-black leading-relaxed max-w-xs drop-shadow-md">
                {currentStory.content}
              </p>
            </div>
          ) : (
            <div className="w-full h-full bg-black flex items-center justify-center relative">
              <img
                src={currentStory.mediaUrl}
                alt="Story"
                className="w-full h-full object-cover"
              />
              {currentStory.content && (
                <div className="absolute inset-x-0 bottom-16 p-4 bg-gradient-to-t from-black/90 via-black/40 to-transparent text-white text-center font-medium text-sm">
                  {currentStory.content}
                </div>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM QUICK REPLY BAR (SAVES TO PRIVATE CHAT) */}
        <div className="p-3 bg-black/60 backdrop-blur-md z-30">
          {replySentSuccess ? (
            <div className="py-2 text-center text-xs font-bold text-emerald-400">
              Message envoyé en privé à {currentStory.authorName} !
            </div>
          ) : (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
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
        </div>

      </div>

    </div>
  );
}
