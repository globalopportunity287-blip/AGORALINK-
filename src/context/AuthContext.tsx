import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  type User as FirebaseUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendEmailVerification,
  updateProfile as updateFirebaseProfile,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/firebase';
import {
  getUserProfile,
  syncUserProfile,
  updateUserProfile,
  seedInitialCommunityDataIfEmpty,
} from '../firebase/firestoreService';
import { TEST_PROFILES } from '../firebase/seedRealisticCommunity';
import type { UserProfile, UserRole } from '../firebase/types';

export const ADMIN_EMAIL = 'globalopportunity287@gmail.com';

interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string, name: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  sendMfaEmailVerification: () => Promise<boolean>;
  enableSmsMfa: (phone: string) => Promise<void>;
  updateCurrentProfile: (updates: Partial<UserProfile>) => Promise<void>;
  loginAsDemoAdmin: () => Promise<void>;
  loginAsDemoMember: () => Promise<void>;
  loginAsTestProfile: (profileUid: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = () => setAuthError(null);

  // Sync profile to Firestore and assign admin role automatically
  const resolveAndSyncProfile = async (firebaseUser: FirebaseUser): Promise<UserProfile> => {
    const isTargetAdmin =
      firebaseUser.email?.toLowerCase().trim() === ADMIN_EMAIL.toLowerCase().trim();
    const assignedRole: UserRole = isTargetAdmin ? 'admin' : 'member';

    const existingProfile = await getUserProfile(firebaseUser.uid);

    const profileData: UserProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName:
        firebaseUser.displayName ||
        existingProfile?.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Membre AgoraLink',
      photoURL:
        firebaseUser.photoURL ||
        existingProfile?.photoURL ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${firebaseUser.uid}`,
      coverURL:
        existingProfile?.coverURL ||
        'https://images.unsplash.com/photo-1707343843437-caacff5cfa74?auto=format&fit=crop&w=1200&q=80',
      bio:
        existingProfile?.bio ||
        (isTargetAdmin
          ? 'Administrateur Principal AgoraLink 🛡️ | Passionné d’innovation et de communauté.'
          : 'Membre actif de la communauté AgoraLink ! Bienvenue sur mon profil.'),
      role: isTargetAdmin ? 'admin' : existingProfile?.role || assignedRole,
      mfaEnabled: existingProfile?.mfaEnabled || false,
      phoneNumber: existingProfile?.phoneNumber || '',
      followersCount: existingProfile?.followersCount ?? 48,
      followingCount: existingProfile?.followingCount ?? 32,
      postsCount: existingProfile?.postsCount ?? 1,
      reelsCount: existingProfile?.reelsCount ?? 0,
      status: existingProfile?.status || 'active',
      createdAt: existingProfile?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await syncUserProfile(profileData);
    setUserProfile(profileData);

    // Seed initial posts & reels if database is newly provisioned
    seedInitialCommunityDataIfEmpty(profileData);

    return profileData;
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          await resolveAndSyncProfile(currentUser);
        } catch (err) {
          console.error('Error resolving user profile:', err);
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
      await resolveAndSyncProfile(cred.user);
    } catch (err: any) {
      console.error('Login error:', err);
      let msg = 'Identifiants invalides ou compte introuvable.';
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
        msg = 'Adresse e-mail ou mot de passe incorrect.';
      } else if (err.code === 'auth/user-not-found') {
        msg = 'Aucun compte trouvé avec cet e-mail.';
      } else if (err.code === 'auth/too-many-requests') {
        msg = 'Trop de tentatives échouées. Veuillez réessayer plus tard.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const registerWithEmail = async (email: string, pass: string, name: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      if (name.trim()) {
        await updateFirebaseProfile(cred.user, { displayName: name.trim() });
      }
      await resolveAndSyncProfile(cred.user);
    } catch (err: any) {
      console.error('Register error:', err);
      let msg = 'Échec de la création du compte.';
      if (err.code === 'auth/email-already-in-use') {
        msg = 'Cette adresse e-mail est déjà associée à un compte.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Le mot de passe doit comporter au moins 6 caractères.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Format d’adresse e-mail invalide.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await resolveAndSyncProfile(cred.user);
    } catch (err: any) {
      console.error('Google Sign-in error:', err);
      if (err.code !== 'auth/popup-closed-by-user') {
        setAuthError('Connexion Google impossible. Vérifiez vos identifiants.');
      }
      throw err;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setUser(null);
      setUserProfile(null);
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const sendMfaEmailVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      console.error('Verification email error:', err);
      return false;
    }
  };

  const enableSmsMfa = async (phone: string): Promise<void> => {
    if (!user || !userProfile) return;
    await updateUserProfile(userProfile.uid, {
      mfaEnabled: true,
      phoneNumber: phone,
    });
    setUserProfile((prev) => (prev ? { ...prev, mfaEnabled: true, phoneNumber: phone } : null));
  };

  const updateCurrentProfile = async (updates: Partial<UserProfile>): Promise<void> => {
    if (!userProfile) return;
    await updateUserProfile(userProfile.uid, updates);
    setUserProfile((prev) => (prev ? { ...prev, ...updates } : null));
  };

  // Demo Admin switcher for instant evaluation as globalopportunity287@gmail.com
  const loginAsDemoAdmin = async () => {
    setLoading(true);
    const mockAdmin: UserProfile = {
      uid: 'admin_globalopportunity287',
      email: ADMIN_EMAIL,
      displayName: 'Administrateur Principal',
      photoURL: '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
      coverURL: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
      bio: 'Compte Administrateur Vérifié AgoraLink (globalopportunity287@gmail.com). Gestion globale, sécurité & communauté.',
      role: 'admin',
      mfaEnabled: true,
      phoneNumber: '+33 6 12 34 56 78',
      followersCount: 1420,
      followingCount: 89,
      postsCount: 18,
      reelsCount: 6,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await syncUserProfile(mockAdmin);
    setUserProfile(mockAdmin);
    seedInitialCommunityDataIfEmpty(mockAdmin);
    setLoading(false);
  };

  const loginAsDemoMember = async () => {
    setLoading(true);
    const mockMember: UserProfile = {
      uid: 'member_demo_lucas',
      email: 'lucas.dupont@agoralink.fr',
      displayName: 'Lucas Dupont',
      photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
      coverURL: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=1200&q=80',
      bio: 'Photographe & créateur de contenu. Passionné de voyages, de vidéo et de nouvelles technologies 🚀',
      role: 'member',
      mfaEnabled: false,
      followersCount: 184,
      followingCount: 95,
      postsCount: 4,
      reelsCount: 2,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await syncUserProfile(mockMember);
    setUserProfile(mockMember);
    seedInitialCommunityDataIfEmpty(mockMember);
    setLoading(false);
  };

  const loginAsTestProfile = async (profileUid: string) => {
    setLoading(true);
    const target = TEST_PROFILES.find((p) => p.uid === profileUid);
    if (target) {
      await syncUserProfile(target);
      setUserProfile(target);
    }
    setLoading(false);
  };

  const isAdmin =
    userProfile?.role === 'admin' ||
    user?.email?.toLowerCase().trim() === ADMIN_EMAIL.toLowerCase().trim() ||
    userProfile?.email?.toLowerCase().trim() === ADMIN_EMAIL.toLowerCase().trim();

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        isAdmin,
        loading,
        authError,
        clearAuthError,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        sendMfaEmailVerification,
        enableSmsMfa,
        updateCurrentProfile,
        loginAsDemoAdmin,
        loginAsDemoMember,
        loginAsTestProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
