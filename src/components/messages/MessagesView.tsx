import React, { useState, useEffect, useRef } from 'react';
import {
  MessageCircle,
  Send,
  User,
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
  CheckCheck,
  Sparkles,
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
  compressImageFile,
} from '../../firebase/firestoreService';
import { RoleBadge } from '../common/RoleBadge';

interface MessagesViewProps {
  initialTargetUser?: UserProfile | null;
  onOpenAuthModal?: () => void;
}

export function MessagesView({ initialTargetUser, onOpenAuthModal }: MessagesViewProps) {
  const { userProfile } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Media attachment state
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Call simulation state (audio / video)
  const [activeCallType, setActiveCallType] = useState<'audio' | 'video' | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Call timer
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (activeCallType) {
      timer = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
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

  // Load conversations
  useEffect(() => {
    if (!userProfile) return;
    const unsub = subscribeToConversations(userProfile.uid, (convs) => {
      setConversations(convs);
      if (!activeConversationId && convs.length > 0) {
        setActiveConversationId(convs[0].id);
      }
    });
    return () => unsub && unsub();
  }, [userProfile?.uid]);

  // Load users for new conversation modal
  useEffect(() => {
    const unsub = subscribeToUsers((users) => {
      setAllUsers(users.filter((u) => u.uid !== userProfile?.uid));
    });
    return () => unsub && unsub();
  }, [userProfile?.uid]);

  // If initialTargetUser was provided, open conversation immediately
  useEffect(() => {
    if (initialTargetUser && userProfile) {
      getOrCreateConversation(userProfile, initialTargetUser).then((convId) => {
        setActiveConversationId(convId);
      });
    }
  }, [initialTargetUser, userProfile?.uid]);

  // Subscribe to messages in active conversation
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToMessages(activeConversationId, (msgs) => {
      setMessages(msgs);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    });
    return () => unsub && unsub();
  }, [activeConversationId]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  // Recipient details
  const getRecipientInfo = (conv?: Conversation) => {
    if (!conv || !userProfile) return null;
    const otherUid = conv.participants.find((p) => p !== userProfile.uid);
    if (!otherUid) return null;
    return (
      conv.participantDetails?.[otherUid] || {
        displayName: 'Membre AgoraLink',
        photoURL: 'https://api.dicebear.com/7.x/avataaars/svg?seed=user',
        email: '',
      }
    );
  };

  const recipientInfo = getRecipientInfo(activeConversation);

  // Image attachment handler
  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingImage(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.8);
      setAttachedImage(compressed);
    } catch (err) {
      console.error('Error compressing message image:', err);
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!messageText.trim() && !attachedImage) || !activeConversationId || !userProfile) return;

    const otherUid = activeConversation?.participants.find((p) => p !== userProfile.uid);
    setIsSending(true);

    try {
      await sendMessage(
        activeConversationId,
        {
          conversationId: activeConversationId,
          senderId: userProfile.uid,
          senderName: userProfile.displayName,
          senderPhoto: userProfile.photoURL,
          text: messageText.trim() || (attachedImage ? '📷 Photo partagée' : ''),
          mediaUrl: attachedImage || undefined,
          mediaType: attachedImage ? 'image' : undefined,
        },
        otherUid
      );
      setMessageText('');
      setAttachedImage(null);
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setIsSending(false);
    }
  };

  const handleStartChatWithUser = async (target: UserProfile) => {
    if (!userProfile) return;
    try {
      const convId = await getOrCreateConversation(userProfile, target);
      setActiveConversationId(convId);
      setShowNewChatModal(false);
    } catch (err) {
      console.error('Error creating chat:', err);
    }
  };

  const handleDeleteActiveConversation = async () => {
    if (!activeConversationId) return;
    if (!window.confirm('Voulez-vous vraiment supprimer cette conversation ?')) return;

    try {
      await deleteConversation(activeConversationId);
      setActiveConversationId(null);
    } catch (err) {
      console.error('Error deleting conversation:', err);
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
          Connectez-vous pour échanger des messages instantanés, photos et appels audio/vidéo avec les autres membres.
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
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">Discussions</h3>
          </div>
          <button
            onClick={() => setShowNewChatModal(true)}
            className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 transition"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Nouveau</span>
          </button>
        </div>

        {/* CONVERSATION ITEMS */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1">
          {conversations.map((conv) => {
            const other = getRecipientInfo(conv);
            const isSelected = conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                onClick={() => setActiveConversationId(conv.id)}
                className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition ${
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
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {other?.displayName}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {conv.lastMessageTime
                        ? new Date(conv.lastMessageTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {conv.lastMessage || 'Nouvelle discussion'}
                  </p>
                </div>
              </div>
            );
          })}

          {conversations.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-400">
              <p>Aucune discussion en cours.</p>
              <button
                onClick={() => setShowNewChatModal(true)}
                className="mt-2 text-blue-600 font-semibold hover:underline"
              >
                Démarrer une discussion
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ACTIVE CHAT THREAD */}
      <div
        className={`flex-1 flex flex-col bg-slate-50/50 ${
          activeConversationId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activeConversation && recipientInfo ? (
          <>
            {/* CHAT HEADER WITH CALLS AND DELETE */}
            <div className="p-3.5 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveConversationId(null)}
                  className="md:hidden p-1.5 text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="relative">
                  <img
                    src={recipientInfo.photoURL}
                    alt={recipientInfo.displayName}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    {recipientInfo.displayName}
                  </h4>
                  <span className="text-[10px] text-emerald-600 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    En ligne
                  </span>
                </div>
              </div>

              {/* MESSENGER CALL ACTIONS */}
              <div className="flex items-center gap-1.5">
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
                  onClick={handleDeleteActiveConversation}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  title="Supprimer la conversation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* MESSAGES LIST */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
              {messages.map((m) => {
                const isMe = m.senderId === userProfile.uid;
                return (
                  <div
                    key={m.id}
                    className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMe && (
                      <img
                        src={m.senderPhoto || recipientInfo.photoURL}
                        alt={m.senderName}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div
                      className={`max-w-[80%] rounded-2xl text-xs leading-relaxed overflow-hidden ${
                        isMe
                          ? 'bg-blue-600 text-white rounded-br-xs shadow-xs'
                          : 'bg-white text-slate-800 rounded-bl-xs border border-slate-200 shadow-2xs'
                      }`}
                    >
                      {/* ATTACHED IMAGE IN MESSAGE */}
                      {m.mediaUrl && (
                        <div className="max-w-sm">
                          <img
                            src={m.mediaUrl}
                            alt="Image envoyée"
                            className="w-full max-h-60 object-cover"
                          />
                        </div>
                      )}

                      <div className="px-3.5 py-2">
                        {m.text && <p>{m.text}</p>}
                        <div className="flex items-center justify-end gap-1 text-[9px] mt-1 font-mono">
                          <span className={isMe ? 'text-blue-100' : 'text-slate-400'}>
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isMe && <CheckCheck className="w-3 h-3 text-blue-200 inline" />}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* ATTACHED IMAGE PREVIEW BEFORE SENDING */}
            {attachedImage && (
              <div className="px-4 py-2 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img src={attachedImage} alt="Aperçu" className="w-12 h-12 object-cover rounded-xl border border-slate-200" />
                  <span className="text-xs text-slate-600">Photo prête à l'envoi</span>
                </div>
                <button
                  onClick={() => setAttachedImage(null)}
                  className="p-1 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* MESSAGE INPUT */}
            <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingImage}
                className="p-2.5 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition"
                title="Envoyer une photo de la galerie"
              >
                <ImageIcon className="w-5 h-5" />
              </button>

              <input
                type="text"
                placeholder="Votre message..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="flex-1 px-4 py-2.5 text-xs bg-slate-100 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
              />

              <button
                type="submit"
                disabled={isSending || (!messageText.trim() && !attachedImage)}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition flex items-center justify-center disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
            <MessageCircle className="w-12 h-12 text-slate-300 mb-2" />
            <p className="text-xs">Sélectionnez une discussion pour commencer à discuter.</p>
          </div>
        )}
      </div>

      {/* MESSENGER AUDIO/VIDEO CALL SIMULATION MODAL */}
      {activeCallType && recipientInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-sm bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-800 text-white text-center flex flex-col items-center justify-between min-h-[480px]">
            
            {/* CALL HEADER */}
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                {activeCallType === 'video' ? 'Appel Vidéo AgoraLink' : 'Appel Vocal AgoraLink'}
              </span>
              <h3 className="text-lg font-bold">{recipientInfo.displayName}</h3>
              <p className="text-xs font-mono text-emerald-400">{formatDuration(callDuration)}</p>
            </div>

            {/* AVATAR OR VIDEO PREVIEW */}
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
                <div className="relative">
                  <div className="w-28 h-28 rounded-full p-1 bg-gradient-to-tr from-blue-500 to-indigo-600 animate-pulse">
                    <img
                      src={recipientInfo.photoURL}
                      alt={recipientInfo.displayName}
                      className="w-full h-full rounded-full object-cover border-2 border-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* CALL CONTROLS */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsMuted(!isMuted)}
                className={`p-3.5 rounded-full transition ${
                  isMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
                title={isMuted ? 'Activer micro' : 'Couper micro'}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                onClick={() => setActiveCallType(null)}
                className="p-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-lg transition active:scale-95"
                title="Raccrocher"
              >
                <PhoneOff className="w-6 h-6" />
              </button>

              {activeCallType === 'video' && (
                <button
                  onClick={() => setIsCameraOff(!isCameraOff)}
                  className={`p-3.5 rounded-full transition ${
                    isCameraOff ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                  title={isCameraOff ? 'Activer caméra' : 'Couper caméra'}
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
