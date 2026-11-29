import React, { useState, useEffect, useRef } from 'react';
import {
  MessageCircle,
  Send,
  Search,
  ArrowLeft,
  Users,
  Image as ImageIcon,
  Phone,
  Video,
  Mic,
  MicOff,
  VideoOff,
  PhoneOff,
  Trash2,
  X,
  Check,
  CheckCheck,
  Archive,
  ArchiveRestore,
  Reply,
  ShieldBan,
  ShieldCheck,
  Info,
  AlertCircle,
} from 'lucide-react';
import type { Conversation, ChatMessage, UserProfile } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeToConversations,
  subscribeToMessages,
  sendMessage,
  subscribeToUsers,
  getOrCreateConversation,
  deleteConversation,
  archiveConversation,
  markConversationRead,
  deleteMessage,
  blockUser,
  unblockUser,
  uploadMediaFile,
} from '../../firebase/firestoreService';
import { realtimeClient } from '../../services/realtimeClient';
import { RoleBadge } from '../common/RoleBadge';

interface MessagesViewProps {
  initialTargetUser?: UserProfile | null;
  onOpenAuthModal?: () => void;
}

export function MessagesView({ initialTargetUser, onOpenAuthModal }: MessagesViewProps) {
  const { userProfile, isAdmin } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reply state
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);

  // Typing indicator state
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Media attachment state (photo or video)
  const [attachedMedia, setAttachedMedia] = useState<{ url: string; mediaType: 'image' | 'video'; fileName: string } | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Call overlay state (audio / video)
  const [activeCallType, setActiveCallType] = useState<'audio' | 'video' | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    if (activeCallType) {
      timer = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    } else {
      setCallDuration(0);
      setIsMuted(false);
      setIsCameraOff(false);
    }
    return () => clearInterval(timer);
  }, [activeCallType]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Load conversations (active or archived)
  useEffect(() => {
    if (!userProfile) return;
    const unsub = subscribeToConversations(
      userProfile.uid,
      (convs) => {
        setConversations(convs);
        if (!activeConversationId && convs.length > 0 && !showArchived) {
          setActiveConversationId(convs[0].id);
        }
      },
      showArchived
    );
    return () => unsub && unsub();
  }, [userProfile?.uid, showArchived]);

  // Load users for directory & live presence
  useEffect(() => {
    const unsub = subscribeToUsers((users) => {
      setAllUsers(users.filter((u) => u.uid !== userProfile?.uid));
    });
    return () => unsub && unsub();
  }, [userProfile?.uid]);

  // Listen for real-time typing events over WebSocket
  useEffect(() => {
    const unsub = realtimeClient.subscribe('typing:update', (ev: any) => {
      if (!ev?.conversationId || ev.userId === userProfile?.uid) return;
      setTypingByConv((prev) => ({ ...prev, [ev.conversationId]: Boolean(ev.isTyping) }));
    });
    return () => unsub();
  }, [userProfile?.uid]);

  // Open conversation immediately if initialTargetUser provided
  useEffect(() => {
    if (initialTargetUser && userProfile) {
      setErrorMsg(null);
      getOrCreateConversation(userProfile, initialTargetUser)
        .then((convId) => {
          setActiveConversationId(convId);
        })
        .catch((err) => {
          setErrorMsg(err?.message || 'Impossible de démarrer la discussion.');
        });
    }
  }, [initialTargetUser, userProfile?.uid]);

  // Subscribe to messages in active conversation & mark as read
  useEffect(() => {
    if (!activeConversationId || !userProfile) {
      setMessages([]);
      return;
    }

    markConversationRead(activeConversationId).catch(() => {});

    const unsub = subscribeToMessages(activeConversationId, (msgs) => {
      setMessages(msgs);
      const hasUnreadFromOther = msgs.some((m) => m.senderId !== userProfile.uid && m.receiptStatus !== 'read');
      if (hasUnreadFromOther) {
        markConversationRead(activeConversationId).catch(() => {});
      }
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    });
    return () => unsub && unsub();
  }, [activeConversationId, userProfile?.uid]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  const getRecipientUid = (conv?: Conversation) => {
    if (!conv || !userProfile) return undefined;
    return conv.participants.find((p) => p !== userProfile.uid);
  };

  const getRecipientInfo = (conv?: Conversation) => {
    if (!conv || !userProfile) return null;
    const otherUid = conv.participants.find((p) => p !== userProfile.uid);
    if (!otherUid) return null;
    const liveUser = allUsers.find((u) => u.uid === otherUid);
    const details = conv.participantDetails?.[otherUid];
    return {
      uid: otherUid,
      displayName: liveUser?.displayName || details?.displayName || 'Membre AgoraLink',
      photoURL: liveUser?.photoURL || details?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherUid}`,
      email: liveUser?.email || details?.email || '',
      isOnline: liveUser?.isOnline ?? details?.isOnline ?? false,
      lastSeenAt: liveUser?.lastSeenAt || details?.lastSeenAt,
      profession: liveUser?.profession,
      city: liveUser?.city,
    };
  };

  const recipientInfo = getRecipientInfo(activeConversation);
  const isRecipientTyping = activeConversationId ? Boolean(typingByConv[activeConversationId]) : false;

  const handleInputChange = (val: string) => {
    setMessageText(val);
    if (!activeConversationId) return;
    realtimeClient.sendTyping(activeConversationId, val.trim().length > 0);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (activeConversationId) {
        realtimeClient.sendTyping(activeConversationId, false);
      }
    }, 2200);
  };

  const handleMediaFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setIsUploadingMedia(true);
    try {
      const uploaded = await uploadMediaFile(file);
      setAttachedMedia(uploaded);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors du chargement du média.');
    } finally {
      setIsUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!messageText.trim() && !attachedMedia) || !activeConversationId || !userProfile) return;

    const otherUid = getRecipientUid(activeConversation);
    setIsSending(true);
    setErrorMsg(null);
    realtimeClient.sendTyping(activeConversationId, false);

    try {
      await sendMessage(
        activeConversationId,
        {
          conversationId: activeConversationId,
          senderId: userProfile.uid,
          senderName: userProfile.displayName,
          senderPhoto: userProfile.photoURL,
          text:
            messageText.trim() ||
            (attachedMedia?.mediaType === 'video' ? '🎥 Vidéo partagée' : '📷 Photo partagée'),
          replyToMessageId: replyingTo?.id,
          mediaUrl: attachedMedia?.url,
          mediaType: attachedMedia?.mediaType,
        },
        otherUid
      );
      setMessageText('');
      setAttachedMedia(null);
      setReplyingTo(null);
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de l'envoi du message.");
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    try {
      await deleteMessage(msgId);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de supprimer ce message.');
    }
  };

  const handleArchiveToggle = async (conv: Conversation) => {
    try {
      await archiveConversation(conv.id, !conv.isArchived);
      if (!conv.isArchived && conv.id === activeConversationId) {
        setActiveConversationId(null);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur d'archivage.");
    }
  };

  const handleToggleBlock = async () => {
    if (!recipientInfo || !activeConversation) return;
    const currentlyBlocked = Boolean(activeConversation.isBlocked);
    try {
      if (currentlyBlocked) {
        await unblockUser(recipientInfo.uid);
      } else {
        if (!window.confirm(`Bloquer ${recipientInfo.displayName} ? Vous ne recevrez plus ses messages.`)) return;
        await blockUser(recipientInfo.uid);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de modifier le statut de blocage.');
    }
  };

  const handleStartChatWithUser = async (target: UserProfile) => {
    if (!userProfile) return;
    setErrorMsg(null);
    try {
      const convId = await getOrCreateConversation(userProfile, target);
      setShowArchived(false);
      setActiveConversationId(convId);
      setShowNewChatModal(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de démarrer la discussion.');
    }
  };

  const handleDeleteActiveConversation = async () => {
    if (!activeConversationId) return;
    if (!window.confirm('Voulez-vous vraiment supprimer cette conversation ?')) return;

    try {
      await deleteConversation(activeConversationId);
      setActiveConversationId(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la suppression.');
    }
  };

  if (!userProfile) {
    return (
      <div className="flex flex-col items-center justify-center p-8 min-h-[450px] text-center bg-white rounded-3xl border border-slate-200">
        <div className="w-16 h-16 rounded-3xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
          <MessageCircle className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 mb-1">Messagerie privée AgoraLink</h3>
        <p className="text-xs text-slate-500 max-w-sm mb-6">
          Connectez-vous pour échanger des messages instantanés, photos, vidéos et appels avec tous les membres.
        </p>
        <button
          onClick={onOpenAuthModal}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition"
        >
          Se connecter
        </button>
      </div>
    );
  }

  const filteredConversations = conversations.filter((conv) => {
    if (!showArchived && conv.isArchived) return false;
    if (showArchived && !conv.isArchived) return false;
    if (!convSearch.trim()) return true;
    const other = getRecipientInfo(conv);
    return (
      other?.displayName.toLowerCase().includes(convSearch.toLowerCase()) ||
      (conv.lastMessage || '').toLowerCase().includes(convSearch.toLowerCase())
    );
  });

  const filteredUsers = allUsers.filter(
    (u) =>
      u.displayName.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden h-[calc(100vh-8.5rem)] flex flex-col md:flex-row relative">
      {/* CONVERSATIONS LIST SIDEBAR */}
      <div
        className={`w-full md:w-80 shrink-0 border-r border-slate-200 flex flex-col ${
          activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Messenger</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowArchived(!showArchived)}
                className={`p-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition ${
                  showArchived
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
                title={showArchived ? 'Voir les discussions actives' : 'Voir les archives'}
              >
                <Archive className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setShowNewChatModal(true)}
                className="p-1.5 px-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 transition"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Nouveau</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              placeholder={showArchived ? 'Rechercher dans les archives...' : 'Rechercher une conversation...'}
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {/* CONVERSATION ITEMS */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1">
          {filteredConversations.map((conv) => {
            const other = getRecipientInfo(conv);
            const isSelected = conv.id === activeConversationId;
            const unread = conv.unreadCount || 0;
            const isTypingHere = Boolean(typingByConv[conv.id]);

            return (
              <div
                key={conv.id}
                onClick={() => setActiveConversationId(conv.id)}
                className={`group flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition ${
                  isSelected ? 'bg-blue-50/80 border border-blue-200/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="relative">
                  <img
                    src={other?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
                    alt={other?.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <span
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${
                      other?.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs truncate ${unread > 0 ? 'font-extrabold text-slate-950' : 'font-bold text-slate-900'}`}>
                      {other?.displayName}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {conv.lastMessageTime
                        ? new Date(conv.lastMessageTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`text-xs truncate ${
                        isTypingHere
                          ? 'text-blue-600 font-semibold italic'
                          : unread > 0
                          ? 'text-slate-800 font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      {isTypingHere ? "En train d'écrire..." : conv.lastMessage || 'Nouvelle discussion'}
                    </p>
                    {unread > 0 && (
                      <span className="px-1.5 py-0.5 min-w-[18px] text-center rounded-full bg-blue-600 text-white text-[10px] font-bold">
                        {unread}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {filteredConversations.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-400">
              <p>{showArchived ? 'Aucune conversation archivée.' : 'Aucune discussion en cours.'}</p>
              {!showArchived && (
                <button
                  onClick={() => setShowNewChatModal(true)}
                  className="mt-2 text-blue-600 font-semibold hover:underline"
                >
                  Démarrer une discussion
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ACTIVE CHAT THREAD */}
      <div
        className={`flex-1 flex flex-col bg-slate-50/50 min-w-0 ${
          activeConversationId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activeConversation && recipientInfo ? (
          <>
            {/* CHAT HEADER */}
            <div className="p-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setActiveConversationId(null)}
                  className="md:hidden p-1.5 text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="relative shrink-0">
                  <img
                    src={recipientInfo.photoURL}
                    alt={recipientInfo.displayName}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                  <span
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${
                      recipientInfo.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 truncate">{recipientInfo.displayName}</h4>
                  {isRecipientTyping ? (
                    <span className="text-[10px] text-blue-600 font-semibold animate-pulse block">
                      En train d&apos;écrire...
                    </span>
                  ) : recipientInfo.isOnline ? (
                    <span className="text-[10px] text-emerald-600 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      En ligne
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 block truncate">
                      Hors ligne
                      {recipientInfo.lastSeenAt
                        ? ` · vu à ${new Date(recipientInfo.lastSeenAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* ACTION BUTTONS */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => setActiveCallType('audio')}
                  className="p-2 rounded-xl text-blue-600 bg-blue-50 hover:bg-blue-100 transition"
                  title="Appel vocal"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setActiveCallType('video')}
                  className="p-2 rounded-xl text-blue-600 bg-blue-50 hover:bg-blue-100 transition"
                  title="Appel vidéo"
                >
                  <Video className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleArchiveToggle(activeConversation)}
                  className="p-2 rounded-xl text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition"
                  title={activeConversation.isArchived ? 'Désarchiver' : 'Archiver la conversation'}
                >
                  {activeConversation.isArchived ? (
                    <ArchiveRestore className="w-4 h-4" />
                  ) : (
                    <Archive className="w-4 h-4" />
                  )}
                </button>
                <button
                  onClick={handleToggleBlock}
                  className={`p-2 rounded-xl transition ${
                    activeConversation.isBlocked
                      ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                      : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                  }`}
                  title={activeConversation.isBlocked ? 'Débloquer cet utilisateur' : 'Bloquer cet utilisateur'}
                >
                  {activeConversation.isBlocked ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <ShieldBan className="w-4 h-4" />
                  )}
                </button>
                <button
                  onClick={() => setShowInfoPanel(!showInfoPanel)}
                  className={`p-2 rounded-xl transition ${
                    showInfoPanel ? 'bg-blue-100 text-blue-700' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                  title="Informations sur le contact"
                >
                  <Info className="w-4 h-4" />
                </button>
                <button
                  onClick={handleDeleteActiveConversation}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  title="Supprimer la conversation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="mx-4 mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* MESSAGES LIST */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
              {messages.map((m) => {
                const isMe = m.senderId === userProfile.uid;
                const canDeleteMsg = !m.isDeleted && (isMe || isAdmin);
                const status = m.receiptStatus || (m.isRead ? 'read' : 'sent');

                return (
                  <div
                    key={m.id}
                    className={`group flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMe && (
                      <img
                        src={m.senderPhoto || recipientInfo.photoURL}
                        alt={m.senderName}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    )}

                    {/* Message quick actions (Left of own messages) */}
                    {isMe && !m.isDeleted && (
                      <div className="hidden group-hover:flex items-center gap-1 mb-1">
                        <button
                          onClick={() => setReplyingTo(m)}
                          className="p-1 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-white transition"
                          title="Répondre"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteMsg && (
                          <button
                            onClick={() => handleDeleteMessage(m.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white transition"
                            title="Supprimer ce message"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-[78%] rounded-2xl text-xs leading-relaxed overflow-hidden ${
                        m.isDeleted
                          ? 'bg-slate-100 text-slate-400 italic border border-slate-200'
                          : isMe
                          ? 'bg-blue-600 text-white rounded-br-xs shadow-xs'
                          : 'bg-white text-slate-800 rounded-bl-xs border border-slate-200 shadow-2xs'
                      }`}
                    >
                      {/* QUOTED REPLY BLOCK */}
                      {m.replyPreview && !m.isDeleted && (
                        <div
                          className={`mx-2.5 mt-2 px-2.5 py-1.5 rounded-xl border-l-2 text-[11px] ${
                            isMe
                              ? 'bg-blue-700/60 border-blue-200 text-blue-100'
                              : 'bg-slate-100 border-blue-500 text-slate-600'
                          }`}
                        >
                          <p className="font-bold truncate">{m.replyPreview.senderName}</p>
                          <p className="truncate opacity-90">{m.replyPreview.text}</p>
                        </div>
                      )}

                      {/* ATTACHED MEDIA (IMAGE OR VIDEO) */}
                      {m.mediaUrl && !m.isDeleted && (
                        <div className="max-w-sm bg-black">
                          {m.mediaType === 'video' ? (
                            <video src={m.mediaUrl} controls playsInline className="w-full max-h-64" />
                          ) : (
                            <img
                              src={m.mediaUrl}
                              alt="Média envoyé"
                              className="w-full max-h-64 object-cover"
                            />
                          )}
                        </div>
                      )}

                      <div className="px-3.5 py-2">
                        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                        <div className="flex items-center justify-end gap-1.5 text-[9px] mt-1 font-mono">
                          <span className={isMe && !m.isDeleted ? 'text-blue-100' : 'text-slate-400'}>
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isMe && !m.isDeleted && (
                            <span
                              className="inline-flex items-center gap-0.5"
                              title={status === 'read' ? 'Lu' : status === 'delivered' ? 'Reçu' : 'Envoyé'}
                            >
                              {status === 'read' ? (
                                <>
                                  <CheckCheck className="w-3 h-3 text-cyan-200" />
                                  <span className="text-cyan-200">Lu</span>
                                </>
                              ) : status === 'delivered' ? (
                                <>
                                  <CheckCheck className="w-3 h-3 text-blue-200/80" />
                                  <span className="text-blue-200/80">Reçu</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3 text-blue-200/80" />
                                  <span className="text-blue-200/80">Envoyé</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick reply button (Right of incoming messages) */}
                    {!isMe && !m.isDeleted && (
                      <div className="hidden group-hover:flex items-center gap-1 mb-1">
                        <button
                          onClick={() => setReplyingTo(m)}
                          className="p-1 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-white transition"
                          title="Répondre à ce message"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {isRecipientTyping && (
                <div className="flex items-center gap-2 text-xs text-slate-500 pl-2">
                  <div className="px-3 py-2 rounded-2xl bg-white border border-slate-200 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* REPLY PREVIEW BAR */}
            {replyingTo && (
              <div className="px-4 py-2 bg-blue-50 border-t border-blue-100 flex items-center justify-between gap-2">
                <div className="min-w-0 border-l-2 border-blue-600 pl-2.5">
                  <p className="text-[11px] font-bold text-blue-800">
                    Réponse à {replyingTo.senderName}
                  </p>
                  <p className="text-xs text-slate-600 truncate">{replyingTo.text}</p>
                </div>
                <button
                  onClick={() => setReplyingTo(null)}
                  className="p-1 rounded-full hover:bg-blue-100 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* ATTACHED MEDIA PREVIEW BEFORE SENDING */}
            {attachedMedia && (
              <div className="px-4 py-2 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {attachedMedia.mediaType === 'video' ? (
                    <video src={attachedMedia.url} className="w-16 h-12 object-cover rounded-xl border border-slate-200 bg-black" />
                  ) : (
                    <img
                      src={attachedMedia.url}
                      alt="Aperçu"
                      className="w-12 h-12 object-cover rounded-xl border border-slate-200"
                    />
                  )}
                  <span className="text-xs text-slate-600 font-medium">
                    {attachedMedia.mediaType === 'video' ? 'Vidéo prête à l’envoi' : 'Photo prête à l’envoi'}
                  </span>
                </div>
                <button
                  onClick={() => setAttachedMedia(null)}
                  className="p-1 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* MESSAGE INPUT OR BLOCKED NOTICE */}
            {activeConversation.isBlocked ? (
              <div className="p-3.5 bg-slate-100 border-t border-slate-200 text-center text-xs text-slate-600">
                La messagerie est désactivée car un blocage est actif entre vous et {recipientInfo.displayName}.
              </div>
            ) : (
              <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleMediaFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingMedia}
                  className="p-2.5 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition disabled:opacity-40"
                  title="Envoyer une photo ou vidéo"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  placeholder={isUploadingMedia ? 'Téléversement du média...' : 'Votre message...'}
                  value={messageText}
                  onChange={(e) => handleInputChange(e.target.value)}
                  className="flex-1 px-4 py-2.5 text-xs bg-slate-100 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                />

                <button
                  type="submit"
                  disabled={isSending || isUploadingMedia || (!messageText.trim() && !attachedMedia)}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition flex items-center justify-center disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
            <MessageCircle className="w-12 h-12 text-slate-300 mb-2" />
            <p className="text-xs">Sélectionnez une discussion pour commencer à discuter en temps réel.</p>
          </div>
        )}
      </div>

      {/* CONTACT INFO SIDE PANEL */}
      {showInfoPanel && recipientInfo && (
        <div className="hidden lg:flex w-64 shrink-0 border-l border-slate-200 bg-white p-4 flex-col items-center text-center gap-3">
          <img
            src={recipientInfo.photoURL}
            alt={recipientInfo.displayName}
            className="w-16 h-16 rounded-full object-cover border border-slate-200"
            referrerPolicy="no-referrer"
          />
          <div>
            <h4 className="text-sm font-bold text-slate-900">{recipientInfo.displayName}</h4>
            {recipientInfo.profession && (
              <p className="text-xs text-slate-500 mt-0.5">{recipientInfo.profession}</p>
            )}
            {recipientInfo.city && <p className="text-[11px] text-slate-400 mt-0.5">{recipientInfo.city}</p>}
          </div>
          <div className="w-full pt-3 border-t border-slate-100 space-y-2 text-xs">
            <button
              onClick={handleToggleBlock}
              className="w-full py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <ShieldBan className="w-3.5 h-3.5" />
              <span>{activeConversation?.isBlocked ? 'Débloquer' : 'Bloquer'}</span>
            </button>
          </div>
        </div>
      )}

      {/* MESSENGER AUDIO/VIDEO CALL OVERLAY */}
      {activeCallType && recipientInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-sm bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-800 text-white text-center flex flex-col items-center justify-between min-h-[480px]">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                {activeCallType === 'video' ? 'Appel Vidéo AgoraLink' : 'Appel Vocal AgoraLink'}
              </span>
              <h3 className="text-lg font-bold">{recipientInfo.displayName}</h3>
              <p className="text-xs font-mono text-emerald-400">{formatDuration(callDuration)}</p>
            </div>

            <div className="relative my-6">
              {activeCallType === 'video' && !isCameraOff ? (
                <div className="w-44 h-56 rounded-2xl bg-slate-800 overflow-hidden border-2 border-blue-500 shadow-lg relative">
                  <img
                    src={recipientInfo.photoURL}
                    alt={recipientInfo.displayName}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/60 rounded text-[10px] text-white">
                    {recipientInfo.displayName.split(' ')[0]}
                  </div>
                </div>
              ) : (
                <div className="w-28 h-28 rounded-full p-1 bg-gradient-to-tr from-blue-500 to-indigo-600 animate-pulse">
                  <img
                    src={recipientInfo.photoURL}
                    alt={recipientInfo.displayName}
                    className="w-full h-full rounded-full object-cover border-2 border-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsMuted(!isMuted)}
                className={`p-3.5 rounded-full transition ${
                  isMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                onClick={() => setActiveCallType(null)}
                className="p-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-lg transition active:scale-95"
              >
                <PhoneOff className="w-6 h-6" />
              </button>

              {activeCallType === 'video' && (
                <button
                  onClick={() => setIsCameraOff(!isCameraOff)}
                  className={`p-3.5 rounded-full transition ${
                    isCameraOff ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* NEW CHAT MODAL */}
      {showNewChatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h4 className="text-sm font-bold text-slate-900">Nouvelle discussion</h4>
              <button
                onClick={() => setShowNewChatModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                Fermer
              </button>
            </div>

            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher un membre..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="max-h-60 overflow-y-auto no-scrollbar space-y-1">
              {filteredUsers.map((u) => (
                <div
                  key={u.uid}
                  onClick={() => handleStartChatWithUser(u)}
                  className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 cursor-pointer transition"
                >
                  <div className="relative">
                    <img
                      src={u.photoURL}
                      alt={u.displayName}
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    {u.isOnline && (
                      <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{u.displayName}</p>
                    <RoleBadge role={u.role} size="sm" />
                  </div>
                </div>
              ))}
              {filteredUsers.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-4">Aucun membre trouvé.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
