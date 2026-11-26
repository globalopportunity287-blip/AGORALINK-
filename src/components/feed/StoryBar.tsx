import React from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface StoryBarProps {
  onOpenCreateStory?: () => void;
  onSelectStory?: (story: any) => void;
}

export function StoryBar({ onOpenCreateStory, onSelectStory }: StoryBarProps) {
  const { userProfile } = useAuth();

  const stories = [
    {
      id: 's1',
      name: 'AgoraLink',
      avatar: '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
      isOfficial: true,
    },
    {
      id: 's2',
      name: 'Sophie M.',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80',
    },
    {
      id: 's3',
      name: 'Alex Roy',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
    },
    {
      id: 's4',
      name: 'Camille L.',
      avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=256&q=80',
    },
    {
      id: 's5',
      name: 'Marc V.',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80',
    },
  ];

  return (
    <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-2 px-1">
      {/* USER'S OWN STORY TRIGGER */}
      <div
        onClick={onOpenCreateStory}
        className="flex flex-col items-center shrink-0 cursor-pointer group"
      >
        <div className="relative">
          <img
            src={userProfile?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
            alt="Votre story"
            className="w-14 h-14 md:w-16 md:h-16 rounded-full object-cover p-0.5 border-2 border-slate-200 group-hover:border-blue-500 transition"
            referrerPolicy="no-referrer"
          />
          <div className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center border-2 border-white shadow-xs">
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
          </div>
        </div>
        <span className="text-[11px] font-medium text-slate-700 mt-1 max-w-[64px] truncate">
          Votre story
        </span>
      </div>

      {/* COMMUNITY STORIES */}
      {stories.map((story) => (
        <div
          key={story.id}
          onClick={() => onSelectStory && onSelectStory(story)}
          className="flex flex-col items-center shrink-0 cursor-pointer group"
        >
          <div className="p-0.5 rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 group-hover:scale-105 transition-transform">
            <div className="p-0.5 bg-white rounded-full">
              <img
                src={story.avatar}
                alt={story.name}
                className="w-13 h-13 md:w-15 md:h-15 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
          <span className="text-[11px] font-medium text-slate-700 mt-1 max-w-[64px] truncate">
            {story.name}
          </span>
        </div>
      ))}
    </div>
  );
}
