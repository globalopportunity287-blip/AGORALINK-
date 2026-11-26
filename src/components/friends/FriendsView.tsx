import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  UserCheck,
  Users,
  Check,
  X,
  MessageCircle,
  Search,
  Bell,
  MapPin,
  Briefcase,
} from 'lucide-react';
import type { UserProfile, FriendRequest } from '../../firebase/types';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeToUsers,
  subscribeToFriendRequests,
  subscribeToFriendships,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
} from '../../firebase/firestoreService';
import { RoleBadge } from '../common/RoleBadge';

interface FriendsViewProps {
  onStartChatWithUser: (user: UserProfile) => void;
  onOpenAuthModal?: () => void;
  onViewUserProfile?: (user: UserProfile) => void;
}

export function FriendsView({
  onStartChatWithUser,
  onOpenAuthModal,
  onViewUserProfile,
}: FriendsViewProps) {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [pendingRequests, setPendingRequests] = useState<FriendRequest[]>([]);
  const [acceptedFriendships, setAcceptedFriendships] = useState<FriendRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'suggestions' | 'requests' | 'friends'>('suggestions');
  const [sentRequestUserIds, setSentRequestUserIds] = useState<string[]>([]);
  const [followedUserIds, setFollowedUserIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Subscribe to all users
  useEffect(() => {
    const unsub = subscribeToUsers((all) => {
      setUsers(all.filter((u) => u.uid !== userProfile?.uid));
    });
    return () => unsub && unsub();
  }, [userProfile?.uid]);

  // Subscribe to friend requests & friendships
  useEffect(() => {
    if (!userProfile) return;

    const unsubReq = subscribeToFriendRequests(userProfile.uid, (reqs) => {
      setPendingRequests(reqs);
    });

    const unsubFriends = subscribeToFriendships(userProfile.uid, (friends) => {
      setAcceptedFriendships(friends);
    });

    return () => {
      unsubReq && unsubReq();
      unsubFriends && unsubFriends();
    };
  }, [userProfile?.uid]);

  const acceptedFriendUserIds = acceptedFriendships.map((f) =>
    f.senderId === userProfile?.uid ? f.receiverId : f.senderId
  );

  const handleSendFriendRequest = async (targetUser: UserProfile) => {
    if (!userProfile) {
      if (onOpenAuthModal) onOpenAuthModal();
      return;
    }

    setSentRequestUserIds((prev) => [...prev, targetUser.uid]);
    try {
      await sendFriendRequest(userProfile, targetUser);
    } catch (err) {
      console.error('Error sending friend request:', err);
      setSentRequestUserIds((prev) => prev.filter((id) => id !== targetUser.uid));
    }
  };

  const handleAccept = async (req: FriendRequest) => {
    try {
      await acceptFriendRequest(req.id, req.senderId, req.receiverId);
    } catch (err) {
      console.error('Error accepting friend request:', err);
    }
  };

  const handleDecline = async (reqId: string) => {
    try {
      await declineFriendRequest(reqId);
    } catch (err) {
      console.error('Error declining friend request:', err);
    }
  };

  const toggleFollow = (uid: string) => {
    setFollowedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const suggestions = users.filter((u) => !acceptedFriendUserIds.includes(u.uid));
  const myFriends = users.filter((u) => acceptedFriendUserIds.includes(u.uid));

  const filteredSuggestions = suggestions.filter((u) =>
    u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (u.city && u.city.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (u.profession && u.profession.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 p-5 md:p-6 shadow-xs space-y-5 animate-fade-in">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Amis & Suggestions</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Connectez-vous avec des membres de Kinshasa, Lubumbashi, Dakar, Brazzaville, Abidjan et Goma
          </p>
        </div>

        {/* SEARCH FILTER */}
        <div className="relative w-full sm:w-60">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher par nom, ville..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      </div>

      {/* TABS */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl w-fit">
        <button
          onClick={() => setActiveTab('suggestions')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'suggestions'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Suggestions ({filteredSuggestions.length})
        </button>
        <button
          onClick={() => setActiveTab('requests')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 ${
            activeTab === 'requests'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Demandes reçues</span>
          {pendingRequests.length > 0 && (
            <span className="px-1.5 py-0.2 text-[10px] bg-rose-500 text-white rounded-full">
              {pendingRequests.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('friends')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'friends'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Mes amis ({myFriends.length})
        </button>
      </div>

      {/* TAB 1: SUGGESTIONS */}
      {activeTab === 'suggestions' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredSuggestions.map((member) => {
            const hasSent = sentRequestUserIds.includes(member.uid);
            const isFollowed = followedUserIds.includes(member.uid);

            return (
              <div
                key={member.uid}
                className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white transition hover:shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div
                    onClick={() => onViewUserProfile && onViewUserProfile(member)}
                    className="flex items-center gap-3 mb-2.5 cursor-pointer group"
                  >
                    <div className="relative">
                      <img
                        src={member.photoURL}
                        alt={member.displayName}
                        className="w-12 h-12 rounded-full object-cover border border-slate-200 group-hover:ring-2 group-hover:ring-blue-500 transition"
                        referrerPolicy="no-referrer"
                      />
                      {member.isOnline && (
                        <span
                          className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white"
                          title="En ligne"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-600 transition">
                          {member.displayName}
                        </span>
                        <RoleBadge role={member.role} size="sm" />
                      </div>
                      {member.profession && (
                        <p className="text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                          <Briefcase className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{member.profession}</span>
                        </p>
                      )}
                      {member.city && (
                        <p className="text-[10px] text-slate-400 truncate flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                          <span>{member.city}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {member.bio && (
                    <p className="text-xs text-slate-600 line-clamp-2 mb-3">
                      {member.bio}
                    </p>
                  )}
                </div>

                {/* ACTIONS */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60">
                  <button
                    onClick={() => handleSendFriendRequest(member)}
                    disabled={hasSent}
                    className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      hasSent
                        ? 'bg-slate-200 text-slate-600 cursor-default'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-2xs'
                    }`}
                  >
                    {hasSent ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Demande envoyée</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Ajouter en ami</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => toggleFollow(member.uid)}
                    className={`py-1.5 px-3 rounded-xl text-xs font-semibold border transition ${
                      isFollowed
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {isFollowed ? 'Abonné' : "S'abonner"}
                  </button>

                  <button
                    onClick={() => onStartChatWithUser(member)}
                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                    title="Envoyer un message"
                  >
                    <MessageCircle className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredSuggestions.length === 0 && (
            <div className="col-span-full py-8 text-center text-xs text-slate-400">
              Aucune suggestion trouvée.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DEMANDES REÇUES */}
      {activeTab === 'requests' && (
        <div className="space-y-3">
          {pendingRequests.map((req) => (
            <div
              key={req.id}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <img
                  src={req.senderDetails?.photoURL || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
                  alt="Demandeur"
                  className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    {req.senderDetails?.displayName || 'Membre AgoraLink'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {req.senderDetails?.profession || req.senderDetails?.city || "Souhaite devenir votre ami"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleAccept(req)}
                  className="py-1.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition flex items-center gap-1 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Accepter</span>
                </button>
                <button
                  onClick={() => handleDecline(req.id)}
                  className="py-1.5 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold transition flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Refuser</span>
                </button>
              </div>
            </div>
          ))}

          {pendingRequests.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400">
              Aucune demande d'ami en attente.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MES AMIS */}
      {activeTab === 'friends' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {myFriends.map((f) => (
            <div
              key={f.uid}
              className="p-3 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-3"
            >
              <div
                onClick={() => onViewUserProfile && onViewUserProfile(f)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
              >
                <div className="relative">
                  <img
                    src={f.photoURL}
                    alt={f.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0 group-hover:ring-2 group-hover:ring-blue-500 transition"
                    referrerPolicy="no-referrer"
                  />
                  {f.isOnline && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block truncate group-hover:text-blue-600 transition">
                    {f.displayName}
                  </span>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {f.city || f.profession || 'Ami AgoraLink'}
                  </span>
                </div>
              </div>

              <button
                onClick={() => onStartChatWithUser(f)}
                className="p-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 transition"
                title="Message"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            </div>
          ))}

          {myFriends.length === 0 && (
            <div className="col-span-full py-8 text-center text-xs text-slate-400">
              Vous n'avez pas encore d'amis connectés. Ajoutez des membres depuis l'onglet Suggestions !
            </div>
          )}
        </div>
      )}

    </div>
  );
}
