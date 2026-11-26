import {
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  limit,
} from 'firebase/firestore';
import { db } from './firebase';
import type { UserProfile, Post, Story, Comment } from './types';

export const TEST_PROFILES: UserProfile[] = [
  {
    uid: 'user_sarah_kabila',
    email: 'sarah.kabila@agoralink.cd',
    displayName: 'Sarah Kabila',
    photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=350&q=80',
    coverURL: 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=1200&q=80',
    city: 'Kinshasa, RDC',
    profession: 'Entrepreneure & Designer de Mode',
    bio: 'Fondatrice de Kabila Couture Kinshasa. Créativité, wax contemporain et élégance africaine ✨ Passionnée par le textile durable.',
    role: 'member',
    mfaEnabled: true,
    phoneNumber: '+243 81 234 5678',
    friendsCount: 342,
    followersCount: 1250,
    followingCount: 410,
    postsCount: 2,
    reelsCount: 1,
    isOnline: true,
    status: 'active',
    createdAt: new Date(Date.now() - 3600000 * 24 * 120).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'user_david_mukendi',
    email: 'david.mukendi@agoralink.cd',
    displayName: 'David Mukendi',
    photoURL: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
    coverURL: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1200&q=80',
    city: 'Lubumbashi, RDC',
    profession: 'Développeur Full-Stack & Cloud',
    bio: 'Bâtir des solutions numériques d\'impact pour l\'Afrique. Passionné par React, Cloud Firestore et l\'open source 💻⚡ Conférencier tech.',
    role: 'member',
    mfaEnabled: false,
    friendsCount: 285,
    followersCount: 980,
    followingCount: 320,
    postsCount: 2,
    reelsCount: 1,
    isOnline: true,
    status: 'active',
    createdAt: new Date(Date.now() - 3600000 * 24 * 90).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'user_claire_ndiaye',
    email: 'claire.ndiaye@agoralink.sn',
    displayName: 'Claire Ndiaye',
    photoURL: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=350&q=80',
    coverURL: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
    city: 'Dakar, Sénégal',
    profession: 'Coach Marketing Digital & Stratégie',
    bio: 'J\'aide les marques et créateurs africains à monétiser leur audience et structurer leur présence en ligne 🎯 Formatrice & Podcasteuse.',
    role: 'member',
    mfaEnabled: true,
    phoneNumber: '+221 77 123 4567',
    friendsCount: 420,
    followersCount: 2100,
    followingCount: 380,
    postsCount: 2,
    reelsCount: 2,
    isOnline: false,
    status: 'active',
    createdAt: new Date(Date.now() - 3600000 * 24 * 150).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'user_marc_mbemba',
    email: 'marc.mbemba@agoralink.cg',
    displayName: 'Marc-Antoine Mbemba',
    photoURL: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=350&q=80',
    coverURL: 'https://images.unsplash.com/photo-1477959858617-67f30bc75b82?auto=format&fit=crop&w=1200&q=80',
    city: 'Brazzaville, Congo',
    profession: 'Photographe Urbain & Réalisateur Vidéo',
    bio: 'Raconter l\'Afrique à travers la lumière et le mouvement. Spécialiste street photo et documentaires 📸🎬 Brazzaville vue d\'en haut.',
    role: 'member',
    mfaEnabled: false,
    friendsCount: 195,
    followersCount: 840,
    followingCount: 290,
    postsCount: 2,
    reelsCount: 3,
    isOnline: true,
    status: 'active',
    createdAt: new Date(Date.now() - 3600000 * 24 * 60).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'user_amina_diallo',
    email: 'amina.diallo@agoralink.ci',
    displayName: 'Amina Diallo',
    photoURL: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=350&q=80',
    coverURL: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
    city: 'Abidjan, Côte d\'Ivoire',
    profession: 'Consultante Finance & Éducation',
    bio: 'Démocratiser l\'intelligence financière et l\'investissement productif pour les jeunes et PME 📊💡 Chroniqueuse économique.',
    role: 'member',
    mfaEnabled: true,
    phoneNumber: '+225 07 89 01 23',
    friendsCount: 512,
    followersCount: 3400,
    followingCount: 215,
    postsCount: 1,
    reelsCount: 1,
    isOnline: true,
    status: 'active',
    createdAt: new Date(Date.now() - 3600000 * 24 * 200).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'user_junior_tshibangu',
    email: 'junior.tshibangu@agoralink.cd',
    displayName: 'Junior Tshibangu',
    photoURL: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=350&q=80',
    coverURL: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
    city: 'Goma, RDC',
    profession: 'Étudiant en Informatique & Créateur',
    bio: 'Créateur de contenu, étudiant curieux et passionné de tech. Fier ambassadeur de la jeunesse de Goma 🇨🇩✨ Rire, apprendre et partager.',
    role: 'member',
    mfaEnabled: false,
    friendsCount: 310,
    followersCount: 1100,
    followingCount: 450,
    postsCount: 2,
    reelsCount: 2,
    isOnline: true,
    status: 'active',
    createdAt: new Date(Date.now() - 3600000 * 24 * 45).toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export async function injectRealisticProfilesAndData(): Promise<void> {
  console.log('Injecting 6 realistic African profiles & interactions into Firestore...');

  // 1. Inserer les 6 profils utilisateurs
  for (const profile of TEST_PROFILES) {
    await setDoc(doc(db, 'utilisateurs', profile.uid), profile, { merge: true });
  }

  // 2. Inserer les publications réalistes
  const postsToSeed: Post[] = [
    // Sarah Kabila - Post 1 (Boutique)
    {
      id: 'post_sarah_1',
      authorId: 'user_sarah_kabila',
      authorName: 'Sarah Kabila',
      authorPhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `🎉 Grande annonce ! C'est officiel, la nouvelle collection capsule « Élégance du Fleuve » de Kabila Couture est enfin disponible dans notre showroom de Gombe à Kinshasa et sur commande internationale !\n\nChaque pièce est coupée à la main, mêlant les imprimés wax authentiques et des coupes modernes taillées pour les femmes d'action. Un immense merci à toutes celles et ceux qui soutiennent l'artisanat local congolais ❤️`,
      mediaUrl: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=80',
      mediaType: 'image',
      likesCount: 38,
      reactions: {
        user_david_mukendi: 'love',
        user_claire_ndiaye: 'love',
        user_marc_mbemba: 'like',
        user_amina_diallo: 'care',
        user_junior_tshibangu: 'love',
      },
      reactionsCount: {
        love: 24,
        like: 10,
        care: 4,
      },
      commentsCount: 3,
      sharesCount: 12,
      tags: ['ModeAfricaine', 'Kinshasa', 'KabilaCouture', 'Entrepreneuriat'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    },
    // Sarah Kabila - Post 2 (Inspiration)
    {
      id: 'post_sarah_2',
      authorId: 'user_sarah_kabila',
      authorName: 'Sarah Kabila',
      authorPhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `« Le succès n'est pas le fruit du hasard, mais de la constance à faire ce que les autres abandonnent trop tôt. »\n\nÀ tous les jeunes entrepreneurs qui doutent aujourd'hui : continuez d'avancer pas à pas, votre travail finira toujours par payer ! ✨💪`,
      mediaType: 'none',
      likesCount: 29,
      reactions: {
        user_amina_diallo: 'care',
        user_david_mukendi: 'like',
        user_junior_tshibangu: 'like',
      },
      reactionsCount: {
        like: 18,
        care: 11,
      },
      commentsCount: 2,
      sharesCount: 5,
      tags: ['Motivation', 'Mindset', 'Leadership'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 20).toISOString(),
    },
    // David Mukendi - Post 1 (Tech Tip)
    {
      id: 'post_david_1',
      authorId: 'user_david_mukendi',
      authorName: 'David Mukendi',
      authorPhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `💡 Conseil Dev Web / Cloud Firestore :\n\nPour construire des applications hautement réactives en Afrique avec des connexions parfois intermittentes, pensez toujours à :\n1️⃣ Activer la persistance locale du cache (offline-first)\n2️⃣ Dénormaliser les compteurs clés (likes, commentaires) pour éviter les requêtes N+1\n3️⃣ Exploiter onSnapshot pour des mises à jour en direct sans recharger la page !\n\nL'expérience utilisateur sur mobile doit rester fluide même en 3G. Qu'en pensez-vous ?`,
      mediaUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80',
      mediaType: 'image',
      likesCount: 45,
      reactions: {
        user_sarah_kabila: 'like',
        user_claire_ndiaye: 'like',
        user_junior_tshibangu: 'love',
      },
      reactionsCount: {
        like: 30,
        love: 12,
        wow: 3,
      },
      commentsCount: 2,
      sharesCount: 14,
      tags: ['DevWeb', 'TechAfrica', 'Firestore', 'React'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 10).toISOString(),
    },
    // David Mukendi - Post 2 (Débat tech)
    {
      id: 'post_david_2',
      authorId: 'user_david_mukendi',
      authorName: 'David Mukendi',
      authorPhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `Débat ouvert à la communauté AgoraLink 🌍 :\n\nSelon vous, quel est le secteur qui va connaître la plus grande transformation technologique en Afrique subsaharienne dans les 5 prochaines années ?\n\n🔹 L'AgriTech (modernisation agricole)\n🔹 La FinTech & Paiements mobiles\n🔹 L'EdTech & Formation aux métiers de demain\n\nPartagez votre avis en commentaire !`,
      mediaType: 'none',
      likesCount: 33,
      reactions: {
        user_amina_diallo: 'like',
        user_marc_mbemba: 'like',
        user_claire_ndiaye: 'love',
      },
      reactionsCount: {
        like: 21,
        love: 10,
        care: 2,
      },
      commentsCount: 3,
      sharesCount: 8,
      tags: ['DebatTech', 'AvenirNumerique', 'Afrique'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 28).toISOString(),
    },
    // Claire Ndiaye - Post 1 (Marketing)
    {
      id: 'post_claire_1',
      authorId: 'user_claire_ndiaye',
      authorName: 'Claire Ndiaye',
      authorPhoto: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `🚀 5 erreurs classiques que je vois chez les entrepreneurs qui débutent sur les réseaux sociaux :\n\n❌ Publier sans définir une ligne éditoriale claire\n❌ Vendre dès le premier post sans apporter de valeur\n❌ Négliger les réponses aux commentaires et messages privés\n❌ Oublier les formats vidéo courts (Reels, TikTok)\n❌ Attendre la « perfection » avant de poster\n\nLa clarté et la régularité battent toujours la complexité. Enregistrez ce post pour vos prochaines publications ! 📌`,
      mediaUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
      mediaType: 'image',
      likesCount: 52,
      reactions: {
        user_sarah_kabila: 'love',
        user_david_mukendi: 'like',
        user_amina_diallo: 'love',
        user_junior_tshibangu: 'wow',
      },
      reactionsCount: {
        love: 28,
        like: 20,
        wow: 4,
      },
      commentsCount: 2,
      sharesCount: 21,
      tags: ['MarketingDigital', 'Strategie', 'Croissance', 'Dakar'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 14).toISOString(),
    },
    // Marc-Antoine Mbemba - Post 1 (Photos Brazzaville)
    {
      id: 'post_marc_1',
      authorId: 'user_marc_mbemba',
      authorName: 'Marc-Antoine Mbemba',
      authorPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `📸 Série photo urbaine : Brazzaville au coucher du soleil.\n\nQuand la lumière dorée se pose sur les pirogues du fleuve et que la brume enveloppe les deux capitales les plus proches du monde... La magie opère. Notre continent regorge de poésie visuelle ! 🌅🇨🇬`,
      mediaUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80',
      mediaType: 'image',
      likesCount: 64,
      reactions: {
        user_sarah_kabila: 'love',
        user_david_mukendi: 'love',
        user_junior_tshibangu: 'wow',
      },
      reactionsCount: {
        love: 42,
        like: 16,
        wow: 6,
      },
      commentsCount: 2,
      sharesCount: 19,
      tags: ['Photographie', 'Brazzaville', 'FleuveCongo', 'Art'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
    },
    // Amina Diallo - Post 1 (Finance)
    {
      id: 'post_amina_1',
      authorId: 'user_amina_diallo',
      authorName: 'Amina Diallo',
      authorPhoto: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `📊 La règle financière essentielle pour les indépendants et entrepreneurs :\n\nBeaucoup font l'erreur de mélanger la caisse de leur entreprise et leurs finances personnelles. Résultat : une sensation de travailler dur sans jamais accumuler de réserve.\n\n3 règles d'or pour vous protéger :\n1. Versez-vous un salaire fixe chaque mois, quel que soit le chiffre d'affaires du moment.\n2. Gardez 3 mois de charges professionnelles sur un compte tampon.\n3. Investissez 10% de vos gains dans des actifs durables (foncier, formation, fonds diversifiés).\n\nL'indépendance financière s'apprend dès le premier franc CFA généré ! 💼✨`,
      mediaUrl: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=1200&q=80',
      mediaType: 'image',
      likesCount: 58,
      reactions: {
        user_sarah_kabila: 'love',
        user_claire_ndiaye: 'care',
        user_david_mukendi: 'like',
        user_junior_tshibangu: 'like',
      },
      reactionsCount: {
        like: 25,
        love: 22,
        care: 11,
      },
      commentsCount: 2,
      sharesCount: 27,
      tags: ['FinancePerso', 'Abidjan', 'Investissement', 'Conseils'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
    },
    // Junior Tshibangu - Post 1 (Humour & Tech)
    {
      id: 'post_junior_1',
      authorId: 'user_junior_tshibangu',
      authorName: 'Junior Tshibangu',
      authorPhoto: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=350&q=80',
      authorRole: 'member',
      content: `Quand ton projet d'informatique compile du premier coup à 2h du matin sans aucun avertissement sur le terminal... 🧐 Tu te demandes quel est le piège caché 😂\n\nForce à tous les étudiants qui préparent leurs examens et projets de fin d'année ! On est ensemble depuis Goma ! 📚💻`,
      mediaType: 'none',
      likesCount: 41,
      reactions: {
        user_david_mukendi: 'haha',
        user_sarah_kabila: 'haha',
        user_claire_ndiaye: 'haha',
      },
      reactionsCount: {
        haha: 29,
        like: 10,
        love: 2,
      },
      commentsCount: 2,
      sharesCount: 7,
      tags: ['VieEtudiante', 'HumourTech', 'Goma', 'Programmation'],
      isFlagged: false,
      createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
  ];

  for (const post of postsToSeed) {
    await setDoc(doc(db, 'publications', post.id), post, { merge: true });
  }

  // 3. Commentaires naturels croisés
  const commentsToSeed: { postId: string; comment: Comment }[] = [
    {
      postId: 'post_sarah_1',
      comment: {
        id: 'comm_sarah_1',
        targetId: 'post_sarah_1',
        authorId: 'user_claire_ndiaye',
        authorName: 'Claire Ndiaye',
        authorPhoto: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=350&q=80',
        content: 'Félicitations ma chère Sarah ! Les motifs sont somptueux, je passe commande pour ma prochaine conférence à Dakar 😍👏',
        likesCount: 5,
        createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
      },
    },
    {
      postId: 'post_sarah_1',
      comment: {
        id: 'comm_sarah_2',
        targetId: 'post_sarah_1',
        parentCommentId: 'comm_sarah_1',
        authorId: 'user_sarah_kabila',
        authorName: 'Sarah Kabila',
        authorPhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=350&q=80',
        content: '@Claire Ndiaye Merci infiniment Claire ! Je te réserve la robe turquoise en priorité ❤️',
        likesCount: 3,
        createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
      },
    },
    {
      postId: 'post_david_1',
      comment: {
        id: 'comm_david_1',
        targetId: 'post_david_1',
        authorId: 'user_junior_tshibangu',
        authorName: 'Junior Tshibangu',
        authorPhoto: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=350&q=80',
        content: 'Superbe astuce grand frère David ! On applique justement ce pattern sur notre projet académique à Goma 🙌',
        likesCount: 4,
        createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
      },
    },
    {
      postId: 'post_david_1',
      comment: {
        id: 'comm_david_2',
        targetId: 'post_david_1',
        authorId: 'user_david_mukendi',
        authorName: 'David Mukendi',
        authorPhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
        parentCommentId: 'comm_david_1',
        content: '@Junior Tshibangu Excellent réflexe Junior ! N\'hésite pas si tu as des questions sur la gestion d\'état réactive.',
        likesCount: 2,
        createdAt: new Date(Date.now() - 3600000 * 7).toISOString(),
      },
    },
    {
      postId: 'post_claire_1',
      comment: {
        id: 'comm_claire_1',
        targetId: 'post_claire_1',
        authorId: 'user_amina_diallo',
        authorName: 'Amina Diallo',
        authorPhoto: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=350&q=80',
        content: 'Tellement vrai Claire ! Le point 2 est capital : créer la confiance avant de demander la transaction. Bravo pour cette synthèse.',
        likesCount: 7,
        createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
      },
    },
    {
      postId: 'post_junior_1',
      comment: {
        id: 'comm_junior_1',
        targetId: 'post_junior_1',
        authorId: 'user_david_mukendi',
        authorName: 'David Mukendi',
        authorPhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
        content: 'La fameuse règle : "Si ça marche du premier coup, c\'est que le test n\'était pas branché" 😂 Bon courage Junior !',
        likesCount: 9,
        createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
      },
    },
  ];

  for (const item of commentsToSeed) {
    await setDoc(
      doc(db, 'publications', item.postId, 'commentaires', item.comment.id),
      item.comment,
      { merge: true }
    );
  }

  // 4. Inserer les 6 stories actives (24h)
  const storiesToSeed: Story[] = [
    {
      id: 'story_sarah',
      authorId: 'user_sarah_kabila',
      authorName: 'Sarah Kabila',
      authorPhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=350&q=80',
      type: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
      content: 'En plein fitting pour le défilé de demain à Gombe ! ✂️👗 Restez branchés sur AgoraLink.',
      gradient: 'from-amber-600 via-rose-600 to-indigo-700',
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
      expiresAt: new Date(Date.now() + 3600000 * 22).toISOString(),
    },
    {
      id: 'story_david',
      authorId: 'user_david_mukendi',
      authorName: 'David Mukendi',
      authorPhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
      type: 'text',
      content: 'Session de code nocturne sur AgoraLink ☕🚀 La synchronisation temps réel avec Firestore est juste magique ! Bonne nuit à tous.',
      gradient: 'from-blue-600 via-indigo-700 to-slate-900',
      createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
      expiresAt: new Date(Date.now() + 3600000 * 20).toISOString(),
    },
    {
      id: 'story_claire',
      authorId: 'user_claire_ndiaye',
      authorName: 'Claire Ndiaye',
      authorPhoto: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=350&q=80',
      type: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80',
      content: 'Atelier masterclass stratégie digitale en direct de Dakar ! 🎙️ Merci aux 50 participants.',
      gradient: 'from-rose-500 via-purple-600 to-indigo-700',
      createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
      expiresAt: new Date(Date.now() + 3600000 * 19).toISOString(),
    },
    {
      id: 'story_marc',
      authorId: 'user_marc_mbemba',
      authorName: 'Marc-Antoine Mbemba',
      authorPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=350&q=80',
      type: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
      content: 'Tournage en cours près du Pont du 15 Août à Brazzaville 🌅 La lumière est parfaite.',
      gradient: 'from-amber-500 to-rose-600',
      createdAt: new Date(Date.now() - 3600000 * 7).toISOString(),
      expiresAt: new Date(Date.now() + 3600000 * 17).toISOString(),
    },
    {
      id: 'story_amina',
      authorId: 'user_amina_diallo',
      authorName: 'Amina Diallo',
      authorPhoto: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=350&q=80',
      type: 'text',
      content: '💡 Conseil du jour : Votre premier et meilleur investissement, c\'est votre formation financière ! Prenez 20 minutes aujourd\'hui pour lire un bilan.',
      gradient: 'from-emerald-600 via-teal-700 to-blue-800',
      createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
      expiresAt: new Date(Date.now() + 3600000 * 16).toISOString(),
    },
    {
      id: 'story_junior',
      authorId: 'user_junior_tshibangu',
      authorName: 'Junior Tshibangu',
      authorPhoto: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=350&q=80',
      type: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
      content: 'Vue matinale sur le lac Kivu, bonne journée à toute la famille AgoraLink ! 💙🇨🇩',
      gradient: 'from-sky-500 to-indigo-600',
      createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
      expiresAt: new Date(Date.now() + 3600000 * 21).toISOString(),
    },
  ];

  for (const story of storiesToSeed) {
    await setDoc(doc(db, 'stories', story.id), story, { merge: true });
  }

  console.log('Seeding of 6 realistic profiles, posts, comments and stories complete!');
}

export async function checkAndSeedRealisticProfiles(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'stories'), limit(1)));
    if (snap.empty) {
      await injectRealisticProfilesAndData();
    }
  } catch (err) {
    console.warn('Check seed warning:', err);
  }
}
