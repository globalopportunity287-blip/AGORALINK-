export type UserRole = 'admin' | 'member';
export type UserStatus = 'active' | 'suspended';

export type ReactionType = 'like' | 'love' | 'care' | 'haha' | 'wow' | 'sad' | 'angry';

export interface ReactionDetail {
  userId: string;
  userName: string;
  userPhoto?: string;
  type: ReactionType;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  coverURL?: string;
  bio?: string;
  city?: string;
  profession?: string;
  role: UserRole;
  mfaEnabled?: boolean;
  phoneNumber?: string;
  friendsCount?: number;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  reelsCount: number;
  isOnline?: boolean;
  lastSeenAt?: string;
  status: UserStatus;
  following?: string[];
  blockedUsers?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedPostMeta {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorRole?: UserRole;
  content: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  createdAt: string;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorRole?: UserRole;
  content: string;
  mediaUrl?: string;
  mediaType: 'image' | 'video' | 'none';
  bgGradient?: string;
  privacy?: 'public' | 'friends' | 'only_me';
  isAnnouncement?: boolean;
  announcementPriority?: 'info' | 'nouveaute' | 'urgent';
  isEdited?: boolean;
  likesCount: number;
  reactions?: Record<string, ReactionType>;
  reactionsCount?: Partial<Record<ReactionType, number>>;
  commentsCount: number;
  sharesCount: number;
  sharedPost?: SharedPostMeta;
  tags?: string[];
  isFlagged?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  targetId: string;
  parentCommentId?: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  content: string;
  likesCount?: number;
  likedBy?: string[];
  replies?: Comment[];
  createdAt: string;
}

export interface StoryViewer {
  uid: string;
  displayName: string;
  photoURL: string;
  viewedAt: string;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  type: 'text' | 'image' | 'video';
  content?: string;
  mediaUrl?: string;
  gradient?: string;
  viewsCount?: number;
  viewers?: StoryViewer[];
  reactions?: Record<string, string>;
  createdAt: string;
  expiresAt: string;
}

export interface Annonce {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  title: string;
  content: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  priority: 'info' | 'nouveaute' | 'urgent';
  pinned?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface FriendRequest {
  id: string;
  senderId: string;
  receiverId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  senderDetails?: {
    displayName: string;
    photoURL: string;
    city?: string;
    profession?: string;
  };
  receiverDetails?: {
    displayName: string;
    photoURL: string;
    city?: string;
    profession?: string;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface Reel {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorRole?: UserRole;
  videoUrl: string;
  title: string;
  caption?: string;
  soundTitle?: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  isFlagged?: boolean;
  createdAt: string;
}

export interface Conversation {
  id: string;
  participants: string[];
  participantDetails: Record<string, {
    displayName: string;
    photoURL: string;
    email: string;
    isOnline?: boolean;
    lastSeenAt?: string;
  }>;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
  isArchived?: boolean;
  isBlocked?: boolean;
  unreadBy?: string[];
  updatedAt: string;
}

export interface MessageAttachment {
  id: string;
  url: string;
  mediaType: 'image' | 'video';
  fileName?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  isDeleted?: boolean;
  replyToMessageId?: string;
  replyPreview?: {
    id: string;
    senderName: string;
    text: string;
  };
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  attachments?: MessageAttachment[];
  receiptStatus?: 'sent' | 'delivered' | 'read';
  isRead?: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  targetUserId: string;
  type:
    | 'like'
    | 'reaction'
    | 'comment'
    | 'reply'
    | 'friend_request'
    | 'friend_accept'
    | 'follow'
    | 'message'
    | 'conversation'
    | 'broadcast'
    | 'admin';
  title: string;
  message: string;
  senderId?: string;
  senderName?: string;
  senderPhoto?: string;
  targetLink?: string;
  read: boolean;
  createdAt: string;
}

export interface FavoriteItem {
  id: string;
  userId: string;
  postId: string;
  createdAt: string;
}
