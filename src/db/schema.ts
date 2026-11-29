import { relations } from 'drizzle-orm';
import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// 1. USERS (Authentication & Core Account)
export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('member'), // 'admin' | 'member'
  status: text('status').notNull().default('active'), // 'active' | 'suspended'
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  phoneNumber: text('phone_number'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 2. PROFILES (Social Profile Metadata & Presence)
export const profiles = pgTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  photoUrl: text('photo_url').notNull(),
  coverUrl: text('cover_url'),
  bio: text('bio'),
  city: text('city'),
  profession: text('profession'),
  friendsCount: integer('friends_count').notNull().default(0),
  followersCount: integer('followers_count').notNull().default(0),
  followingCount: integer('following_count').notNull().default(0),
  postsCount: integer('posts_count').notNull().default(0),
  reelsCount: integer('reels_count').notNull().default(0),
  isOnline: boolean('is_online').notNull().default(false),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 3. BLOCKED_USERS
export const blockedUsers = pgTable(
  'blocked_users',
  {
    id: serial('id').primaryKey(),
    blockerId: text('blocker_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('blocked_users_pair_idx').on(table.blockerId, table.blockedId)]
);

// 4. FRIEND_REQUESTS (Also stores friendships via status = 'accepted')
export const friendRequests = pgTable(
  'friend_requests',
  {
    id: text('id').primaryKey(),
    senderId: text('sender_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    receiverId: text('receiver_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'declined' | 'cancelled'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('friend_requests_sender_idx').on(table.senderId),
    index('friend_requests_receiver_idx').on(table.receiverId),
  ]
);

// 5. FOLLOWS
export const follows = pgTable(
  'follows',
  {
    id: serial('id').primaryKey(),
    followerId: text('follower_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    followingId: text('following_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('follows_pair_idx').on(table.followerId, table.followingId)]
);

// 6. CONVERSATIONS
export const conversations = pgTable('conversations', {
  id: text('id').primaryKey(),
  lastMessage: text('last_message'),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. CONVERSATION_MEMBERS
export const conversationMembers = pgTable(
  'conversation_members',
  {
    id: serial('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    isArchived: boolean('is_archived').notNull().default(false),
    unreadCount: integer('unread_count').notNull().default(0),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('conversation_member_idx').on(table.conversationId, table.userId),
    index('conversation_members_user_idx').on(table.userId),
  ]
);

// 8. MESSAGES
export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: text('sender_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    replyToMessageId: text('reply_to_message_id'),
    text: text('text').notNull().default(''),
    isDeleted: boolean('is_deleted').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('messages_conv_created_idx').on(table.conversationId, table.createdAt)]
);

// 9. MESSAGE_ATTACHMENTS
export const messageAttachments = pgTable(
  'message_attachments',
  {
    id: text('id').primaryKey(),
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    mediaType: text('media_type').notNull(), // 'image' | 'video'
    fileName: text('file_name'),
    sizeBytes: integer('size_bytes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('message_attachments_msg_idx').on(table.messageId)]
);

// 10. MESSAGE_RECEIPTS (Sent, Delivered, Read per recipient)
export const messageReceipts = pgTable(
  'message_receipts',
  {
    id: serial('id').primaryKey(),
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    status: text('status').notNull().default('sent'), // 'sent' | 'delivered' | 'read'
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('message_receipts_msg_user_idx').on(table.messageId, table.userId),
    index('message_receipts_user_idx').on(table.userId),
  ]
);

// 11. POSTS
export const posts = pgTable(
  'posts',
  {
    id: text('id').primaryKey(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    bgGradient: text('bg_gradient'),
    privacy: text('privacy').notNull().default('public'), // 'public' | 'friends' | 'only_me'
    isAnnouncement: boolean('is_announcement').notNull().default(false),
    announcementPriority: text('announcement_priority'), // 'info' | 'nouveaute' | 'urgent'
    sharedPostId: text('shared_post_id'),
    sharedPostJson: jsonb('shared_post_json'),
    tags: jsonb('tags').$type<string[]>().default([]),
    likesCount: integer('likes_count').notNull().default(0),
    commentsCount: integer('comments_count').notNull().default(0),
    sharesCount: integer('shares_count').notNull().default(0),
    isFlagged: boolean('is_flagged').notNull().default(false),
    isEdited: boolean('is_edited').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('posts_privacy_created_idx').on(table.privacy, table.createdAt),
    index('posts_author_idx').on(table.authorId),
  ]
);

// 12. POST_MEDIA
export const postMedia = pgTable(
  'post_media',
  {
    id: text('id').primaryKey(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    mediaType: text('media_type').notNull(), // 'image' | 'video'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('post_media_post_idx').on(table.postId)]
);

// 13. COMMENTS (Supports nested replies and both posts/reels)
export const comments = pgTable(
  'comments',
  {
    id: text('id').primaryKey(),
    postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull().default('post'), // 'post' | 'reel'
    targetId: text('target_id').notNull(),
    parentCommentId: text('parent_comment_id'),
    authorId: text('author_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    likesCount: integer('likes_count').notNull().default(0),
    likedBy: jsonb('liked_by').$type<string[]>().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('comments_target_idx').on(table.targetId, table.createdAt)]
);

// 14. REACTIONS (Multiple Facebook-style reactions per post)
export const reactions = pgTable(
  'reactions',
  {
    id: serial('id').primaryKey(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'like' | 'love' | 'care' | 'haha' | 'wow' | 'sad' | 'angry'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reactions_post_user_idx').on(table.postId, table.userId),
    index('reactions_post_idx').on(table.postId),
  ]
);

// 15. NOTIFICATIONS
export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    targetUserId: text('target_user_id').notNull(), // 'all' or specific uid
    type: text('type').notNull(), // 'message' | 'like' | 'reaction' | 'comment' | 'reply' | 'friend_request' | 'friend_accept' | 'follow' | 'broadcast' | 'admin'
    title: text('title').notNull(),
    message: text('message').notNull(),
    senderId: text('sender_id'),
    senderName: text('sender_name'),
    senderPhoto: text('sender_photo'),
    targetLink: text('target_link'),
    readBy: jsonb('read_by').$type<string[]>().default([]),
    read: boolean('read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_target_created_idx').on(table.targetUserId, table.createdAt)]
);

// 16. STORIES (24h interactive stories)
export const stories = pgTable('stories', {
  id: text('id').primaryKey(),
  authorId: text('author_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  type: text('type').notNull().default('text'), // 'text' | 'image' | 'video'
  content: text('content'),
  mediaUrl: text('media_url'),
  gradient: text('gradient'),
  viewsCount: integer('views_count').notNull().default(0),
  viewers: jsonb('viewers').$type<Array<{ uid: string; displayName: string; photoURL: string; viewedAt: string }>>().default([]),
  reactions: jsonb('reactions').$type<Record<string, string>>().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

// 17. REELS
export const reels = pgTable('reels', {
  id: text('id').primaryKey(),
  authorId: text('author_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  videoUrl: text('video_url').notNull(),
  title: text('title').notNull(),
  caption: text('caption'),
  soundTitle: text('sound_title'),
  likesCount: integer('likes_count').notNull().default(0),
  likedBy: jsonb('liked_by').$type<string[]>().default([]),
  commentsCount: integer('comments_count').notNull().default(0),
  sharesCount: integer('shares_count').notNull().default(0),
  isFlagged: boolean('is_flagged').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 18. ANNOUNCEMENTS
export const announcements = pgTable('announcements', {
  id: text('id').primaryKey(),
  authorId: text('author_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  content: text('content').notNull(),
  mediaUrl: text('media_url'),
  mediaType: text('media_type').default('none'),
  priority: text('priority').notNull().default('info'),
  pinned: boolean('pinned').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 19. FAVORITES
export const favorites = pgTable(
  'favorites',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('favorites_user_post_idx').on(table.userId, table.postId)]
);

// 20. POST_REPORTS (Signalements)
export const postReports = pgTable('post_reports', {
  id: text('id').primaryKey(),
  postId: text('post_id')
    .notNull()
    .references(() => posts.id, { onDelete: 'cascade' }),
  reporterId: text('reporter_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  reason: text('reason').notNull().default('Contenu inapproprié'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// RELATIONS
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.uid], references: [profiles.userId] }),
  posts: many(posts),
  stories: many(stories),
  reels: many(reels),
}));

export const profilesRelations = relations(profiles, ({ one }) => ({
  user: one(users, { fields: [profiles.userId], references: [users.uid] }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(profiles, { fields: [posts.authorId], references: [profiles.userId] }),
  media: many(postMedia),
  reactions: many(reactions),
  comments: many(comments),
}));

export const postMediaRelations = relations(postMedia, ({ one }) => ({
  post: one(posts, { fields: [postMedia.postId], references: [posts.id] }),
}));

export const conversationsRelations = relations(conversations, ({ many }) => ({
  members: many(conversationMembers),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
  attachments: many(messageAttachments),
  receipts: many(messageReceipts),
}));
