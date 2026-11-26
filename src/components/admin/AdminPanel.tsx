import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  Grid,
  Film,
  AlertTriangle,
  Megaphone,
  UserCheck,
  UserX,
  Trash2,
  CheckCircle,
  Search,
  Send,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, ADMIN_EMAIL } from '../../context/AuthContext';
import {
  subscribeToUsers,
  subscribeToPublications,
  subscribeToReels,
  adminUpdateUserRole,
  adminUpdateUserStatus,
  deletePublication,
  deleteReel,
  sendGlobalBroadcast,
  flagPublication,
  reseedRealisticProfiles,
} from '../../firebase/firestoreService';
import type { UserProfile, Post, Reel } from '../../firebase/types';
import { RoleBadge } from '../common/RoleBadge';

interface AdminPanelProps {
  onBack: () => void;
}

export function AdminPanel({ onBack }: AdminPanelProps) {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [activeTab, setActiveTab] = useState<'stats' | 'members' | 'posts' | 'reels' | 'broadcast'>('stats');
  
  // Search filter
  const [searchMember, setSearchMember] = useState('');
  
  // Broadcast announcement form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastSuccess, setBroadcastSuccess] = useState(false);

  // Reseed state
  const [isReseeding, setIsReseeding] = useState(false);
  const [reseedSuccess, setReseedSuccess] = useState(false);

  const handleReseed = async () => {
    setIsReseeding(true);
    try {
      await reseedRealisticProfiles();
      setReseedSuccess(true);
      setTimeout(() => setReseedSuccess(false), 4000);
    } catch (err) {
      console.error('Error reseeding realistic profiles:', err);
    } finally {
      setIsReseeding(false);
    }
  };

  // Subscribe to all collections for admin overview
  useEffect(() => {
    const unsubUsers = subscribeToUsers((allUsers) => setUsers(allUsers));
    const unsubPosts = subscribeToPublications((allPosts) => setPosts(allPosts));
    const unsubReels = subscribeToReels((allReels) => setReels(allReels));

    return () => {
      unsubUsers && unsubUsers();
      unsubPosts && unsubPosts();
      unsubReels && unsubReels();
    };
  }, []);

  const totalFlaggedPosts = posts.filter((p) => p.isFlagged).length;
  const totalFlaggedReels = reels.filter((r) => r.isFlagged).length;
  const totalReports = totalFlaggedPosts + totalFlaggedReels;

  // Handlers for Member Management
  const handleToggleRole = async (targetUid: string, currentRole: string) => {
    const newRole = currentRole === 'admin' ? 'member' : 'admin';
    try {
      await adminUpdateUserRole(targetUid, newRole);
    } catch (err) {
      console.error('Error updating role:', err);
    }
  };

  const handleToggleStatus = async (targetUid: string, currentStatus: string) => {
    const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await adminUpdateUserStatus(targetUid, newStatus);
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  // Handlers for Moderation
  const handleDeletePost = async (postId: string, authorId?: string) => {
    if (!window.confirm('Supprimer définitivement cette publication ?')) return;
    try {
      await deletePublication(postId, authorId);
    } catch (err) {
      console.error('Error deleting post:', err);
    }
  };

  const handleDeleteReel = async (reelId: string, authorId?: string) => {
    if (!window.confirm('Supprimer définitivement ce Reel ?')) return;
    try {
      await deleteReel(reelId, authorId);
    } catch (err) {
      console.error('Error deleting reel:', err);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim() || !userProfile) return;

    setIsBroadcasting(true);
    try {
      await sendGlobalBroadcast(
        userProfile.displayName || 'Administration AgoraLink',
        userProfile.photoURL,
        broadcastTitle.trim(),
        broadcastMessage.trim()
      );
      setBroadcastSuccess(true);
      setBroadcastTitle('');
      setBroadcastMessage('');
      setTimeout(() => setBroadcastSuccess(false), 4000);
    } catch (err) {
      console.error('Error sending broadcast:', err);
    } finally {
      setIsBroadcasting(false);
    }
  };

  const filteredMembers = users.filter((u) =>
    u.displayName.toLowerCase().includes(searchMember.toLowerCase()) ||
    u.email.toLowerCase().includes(searchMember.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* HEADER */}
      <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-700 rounded-3xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            onClick={onBack}
            className="p-2 rounded-2xl bg-white/20 hover:bg-white/30 text-white transition shrink-0"
            title="Retour au fil principal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-amber-200" />
              <h2 className="text-xl font-black tracking-tight">Panneau Administratif</h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 uppercase tracking-wide">
                Super Admin
              </span>
            </div>
            <p className="text-xs text-amber-100 mt-1">
              Gestion centralisée AgoraLink connectée en temps réel à Firestore · {ADMIN_EMAIL}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleReseed}
            disabled={isReseeding}
            className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-2 border border-white/30"
          >
            <Sparkles className="w-4 h-4 text-amber-200" />
            <span>{isReseeding ? 'Chargement en cours...' : 'Charger les 6 profils de test'}</span>
          </button>
          <button
            onClick={onBack}
            className="px-4 py-2 bg-white text-slate-900 hover:bg-slate-50 text-xs font-bold rounded-xl shadow-xs transition"
          >
            Quitter le panneau
          </button>
        </div>
      </div>

      {reseedSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 animate-fade-in shadow-xs">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>
            Les 6 profils réalistes (Sarah Kabila, David Mukendi, Claire Ndiaye, Marc-Antoine Mbemba, Amina Diallo, Junior Tshibangu) avec leurs publications, réactions et stories actives ont été injectés avec succès dans Firestore !
          </span>
        </div>
      )}

      {/* STATS OVERVIEW CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        
        {/* TOTAL MEMBRES */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Total Membres</span>
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {users.length}
          </p>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{users.filter((u) => u.status === 'active').length} actifs</span>
          </div>
        </div>

        {/* TOTAL PUBLICATIONS */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Publications</span>
            <Grid className="w-5 h-5 text-indigo-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {posts.length}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Flux social en temps réel
          </span>
        </div>

        {/* TOTAL REELS */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Reels Vidéo</span>
            <Film className="w-5 h-5 text-rose-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {reels.length}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Courts formats immersifs
          </span>
        </div>

        {/* SIGNALEMENTS */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Signalements</span>
            <AlertTriangle className={`w-5 h-5 ${totalReports > 0 ? 'text-rose-500' : 'text-slate-400'}`} />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {totalReports}
          </p>
          <span className={`text-[11px] font-medium mt-1 block ${totalReports > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {totalReports > 0 ? 'Éléments à modérer' : 'Aucun signalement'}
          </span>
        </div>

      </div>

      {/* ADMIN NAVIGATION TABS */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-fit overflow-x-auto no-scrollbar max-w-full">
        <button
          onClick={() => setActiveTab('stats')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'stats' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Vue Générale
        </button>
        <button
          onClick={() => setActiveTab('members')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'members' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Gestion Membres ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('posts')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'posts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Modération Posts ({posts.length})
        </button>
        <button
          onClick={() => setActiveTab('reels')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition ${
            activeTab === 'reels' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Modération Reels ({reels.length})
        </button>
        <button
          onClick={() => setActiveTab('broadcast')}
          className={`px-3.5 py-2 text-xs font-bold rounded-xl transition flex items-center gap-1.5 ${
            activeTab === 'broadcast' ? 'bg-amber-500 text-white shadow-xs' : 'text-amber-800 bg-amber-50/80 hover:bg-amber-100'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Diffusion Directe</span>
        </button>
      </div>

      {/* TAB 1: VUE GÉNÉRALE / STATS */}
      {activeTab === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Règles de sécurité & Rôle Administrateur</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Attribution automatique configurée : L'adresse <strong>{ADMIN_EMAIL}</strong> bénéficie
              de tous les privilèges d'administration et de modération sur Firestore.
            </p>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-mono text-slate-700 space-y-1">
              <div>• Base de données : <strong>ai-studio-f4f837c2-9186-49cb-bb62-ff3e5eb87437</strong></div>
              <div>• Règles de sécurité : <strong>firestore.rules (ABAC v2 déployé)</strong></div>
              <div>• Mode modération : <strong>Actif & Instantané</strong></div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-500" />
              <span>Dernières actions & alertes</span>
            </h3>
            <p className="text-xs text-slate-600">
              Diffusez des annonces en temps réel à l'ensemble des utilisateurs connectés avec carillon audio.
            </p>
            <button
              onClick={() => setActiveTab('broadcast')}
              className="w-full py-2.5 px-4 bg-gradient-to-r from-amber-500 to-indigo-600 text-white font-semibold text-xs rounded-xl shadow-xs transition"
            >
              Envoyer une annonce générale maintenant
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: GESTION DES MEMBRES */}
      {activeTab === 'members' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Membres inscrits ({users.length})</h3>
              <p className="text-xs text-slate-500">Promouvoir, rétrograder ou suspendre les comptes</p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Filtrer par nom ou e-mail..."
                value={searchMember}
                onChange={(e) => setSearchMember(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-3">Membre</th>
                  <th className="py-2.5 px-3">Rôle</th>
                  <th className="py-2.5 px-3">Statut</th>
                  <th className="py-2.5 px-3">MFA</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMembers.map((member) => {
                  const isMainAdmin = member.email.toLowerCase().trim() === ADMIN_EMAIL;
                  return (
                    <tr key={member.uid} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={member.photoURL}
                            alt={member.displayName}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block truncate max-w-[150px]">
                              {member.displayName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {member.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <RoleBadge role={member.role} size="sm" />
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            member.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              member.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          ></span>
                          {member.status === 'active' ? 'Actif' : 'Suspendu'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {member.mfaEnabled ? (
                          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Actif
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Non</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* TOGGLE ROLE (PROMOT/DEMOTE) */}
                          <button
                            onClick={() => handleToggleRole(member.uid, member.role)}
                            disabled={isMainAdmin}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition disabled:opacity-40"
                            title={member.role === 'admin' ? 'Rétrograder en Membre' : 'Promouvoir en Admin'}
                          >
                            {member.role === 'admin' ? 'Rétrograder' : 'Promouvoir'}
                          </button>

                          {/* TOGGLE STATUS (SUSPEND/REACTIVATE) */}
                          <button
                            onClick={() => handleToggleStatus(member.uid, member.status)}
                            disabled={isMainAdmin}
                            className={`p-1.5 rounded-lg transition disabled:opacity-40 ${
                              member.status === 'suspended'
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                            title={member.status === 'suspended' ? 'Réactiver le compte' : 'Suspendre le compte'}
                          >
                            {member.status === 'suspended' ? (
                              <UserCheck className="w-4 h-4" />
                            ) : (
                              <UserX className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: MODÉRATION DES POSTS */}
      {activeTab === 'posts' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Publications actives ({posts.length})</h3>
            <span className="text-xs text-slate-500">Suppression immédiate autorisée</span>
          </div>

          <div className="space-y-3">
            {posts.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <img
                    src={p.authorPhoto}
                    alt={p.authorName}
                    className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-slate-900">{p.authorName}</span>
                      <RoleBadge role={p.authorRole} size="sm" />
                      {p.isFlagged && (
                        <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded font-bold">
                          Signalé
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 line-clamp-2 mt-1">{p.content}</p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1 font-mono">
                      <span>{p.likesCount} likes</span>
                      <span>·</span>
                      <span>{p.commentsCount} commentaires</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => flagPublication(p.id, !p.isFlagged)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200 text-xs font-medium transition"
                  >
                    {p.isFlagged ? 'Désignaler' : 'Signaler'}
                  </button>
                  <button
                    onClick={() => handleDeletePost(p.id, p.authorId)}
                    className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition"
                    title="Supprimer la publication"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {posts.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">Aucune publication à modérer.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MODÉRATION DES REELS */}
      {activeTab === 'reels' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Reels vidéo ({reels.length})</h3>
            <span className="text-xs text-slate-500">Contrôle des vidéos verticales</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {reels.map((r) => (
              <div
                key={r.id}
                className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2"
              >
                <div className="relative aspect-[9/16] bg-black rounded-xl overflow-hidden">
                  <video src={r.videoUrl} className="w-full h-full object-cover" />
                  <div className="absolute top-2 right-2">
                    <button
                      onClick={() => handleDeleteReel(r.id, r.authorId)}
                      className="p-1.5 bg-rose-600 text-white rounded-full shadow-md hover:bg-rose-700 transition"
                      title="Supprimer ce Reel"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{r.title}</h4>
                  <p className="text-[10px] text-slate-500">Par {r.authorName}</p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{r.likesCount} likes</p>
                </div>
              </div>
            ))}

            {reels.length === 0 && (
              <div className="col-span-full text-center py-6 text-xs text-slate-400">
                Aucun Reel à modérer.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: DIFFUSION DIRECTE (ANNONCES COMMUNAUTAIRES) */}
      {activeTab === 'broadcast' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs max-w-xl mx-auto space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Diffuser une annonce globale</h3>
              <p className="text-xs text-slate-500">
                Alerte instantanée transmise à tous les membres d'AgoraLink avec signal sonore
              </p>
            </div>
          </div>

          {broadcastSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 animate-fade-in">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>Annonce diffusée en direct à toute la communauté AgoraLink !</span>
            </div>
          )}

          <form onSubmit={handleSendBroadcast} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Titre de l'annonce officielle
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Mise à jour communautaire majeure 🚀"
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Message à diffuser
              </label>
              <textarea
                rows={4}
                required
                placeholder="Écrivez le message qui apparaîtra dans le centre de notifications et en bannière..."
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={isBroadcasting}
              className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white font-semibold text-xs rounded-xl shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {isBroadcasting ? (
                <span>Diffusion en cours...</span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Diffuser l'annonce en temps réel</span>
                </>
              )}
            </button>
          </form>
        </div>
      )}

    </div>
  );
}
