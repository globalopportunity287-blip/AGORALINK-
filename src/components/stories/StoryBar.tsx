import React, { useState, useEffect } from 'react';
import { Plus, Video, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeToStories } from '../../firebase/firestoreService';
import type { Story } from '../../firebase/types';
import { StoryViewerModal } from './StoryViewerModal';
import { CreateStoryModal } from './CreateStoryModal';

export function StoryBar() {
  const { userProfile } = useAuth();
  const [stories, setStories] = useState<Story[]>([]);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedStoryIndex, setSelectedStoryIndex] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStories((loadedStories) => {
      setStories(loadedStories);
    });
    return () => unsub && unsub();
  }, []);

  const handleOpenViewer = (index: number) => {
    setSelectedStoryIndex(index);
    setIsViewerOpen(true);
  };

  return (
    <>
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1 px-1">
        
        {/* CREATE STORY CARD (FACEBOOK STYLE) */}
        <div
          onClick={() => setIsCreateOpen(true)}
          className="relative w-28 sm:w-32 h-44 sm:h-48 rounded-2xl overflow-hidden shrink-0 cursor-pointer group bg-slate-100 border border-slate-200/80 shadow-2xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between"
        >
          <div className="h-3/4 w-full overflow-hidden bg-slate-200">
            <img
              src={userProfile?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
              alt="Votre story"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="relative h-1/4 bg-white flex flex-col items-center justify-center pt-2">
            <div className="absolute -top-4 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center border-3 border-white shadow-xs group-hover:bg-blue-700 transition">
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-[11px] font-bold text-slate-800">Créer une story</span>
          </div>
        </div>

        {/* ACTIVE STORIES CARDS */}
        {stories.map((story, idx) => (
          <div
            key={story.id}
            onClick={() => handleOpenViewer(idx)}
            className="relative w-28 sm:w-32 h-44 sm:h-48 rounded-2xl overflow-hidden shrink-0 cursor-pointer group shadow-2xs hover:shadow-md transition-all duration-200"
          >
            {/* BACKGROUND (IMAGE, VIDEO OR COLORFUL GRADIENT) */}
            {story.type === 'video' && story.mediaUrl ? (
              <div className="w-full h-full bg-black relative">
                <video
                  src={story.mediaUrl}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
                  muted
                  playsInline
                />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-xs">
                    <Video className="w-4 h-4" />
                  </div>
                </div>
              </div>
            ) : story.type === 'image' && story.mediaUrl ? (
              <img
                src={story.mediaUrl}
                alt={story.authorName}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            ) : (
              <div
                className={`w-full h-full bg-gradient-to-br ${
                  story.gradient || 'from-blue-600 to-indigo-700'
                } p-3 flex items-center justify-center text-center`}
              >
                <p className="text-[11px] font-bold text-white line-clamp-4 leading-snug">
                  {story.content}
                </p>
              </div>
            )}

            {/* DARK GRADIENT OVERLAY */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

            {/* AUTHOR AVATAR WITH FACEBOOK GRADIENT ACTIVE RING */}
            <div className="absolute top-2.5 left-2.5 z-10 p-0.5 rounded-full bg-gradient-to-tr from-blue-500 via-indigo-500 to-pink-500 shadow-sm">
              <img
                src={story.authorPhoto}
                alt={story.authorName}
                className="w-8 h-8 rounded-full object-cover border-2 border-white"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* AUTHOR NAME AT BOTTOM */}
            <div className="absolute bottom-2.5 inset-x-2.5 z-10">
              <span className="text-[11px] font-bold text-white drop-shadow-sm block truncate">
                {story.authorName}
              </span>
            </div>
          </div>
        ))}

        {stories.length === 0 && (
          <div className="p-4 text-xs text-slate-400">
            Aucune story active. Soyez le premier à en publier une !
          </div>
        )}

      </div>

      {/* STORY VIEWER MODAL */}
      <StoryViewerModal
        stories={stories}
        initialIndex={selectedStoryIndex}
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
      />

      {/* STORY CREATOR MODAL */}
      <CreateStoryModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />
    </>
  );
}
