import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  type User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  sendEmailVerification,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/firebase';
import { updateUserProfile } from '../firebase/firestoreService';
import type { UserProfile } from '../firebase/types';
import { apiFetch, setAuthToken } from '../services/authTokenStore';
import { realtimeClient } from '../services/realtimeClient';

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
  const inFlightSyncRef = useRef<{ uid: string; promise: Promise<UserProfile> } | null>(null);

  const clearAuthError = () => setAuthError(null);

  const syncFirebaseUserToPostgres = async (firebaseUser: FirebaseUser): Promise<UserProfile> => {
    if (inFlightSyncRef.current && inFlightSyncRef.current.uid === firebaseUser.uid) {
      return inFlightSyncRef.current.promise;
    }

    const syncPromise = (async () => {
      const idToken = await firebaseUser.getIdToken();
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/firebase-sync', {
        method: 'POST',
        tokenOverride: idToken,
        body: JSON.stringify({
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL,
        }),
      });
      setAuthToken(res.token);
      setUserProfile(res.profile);
      return res.profile;
    })().finally(() => {
      if (inFlightSyncRef.current?.uid === firebaseUser.uid) {
        inFlightSyncRef.current = null;
      }
    });

    inFlightSyncRef.current = { uid: firebaseUser.uid, promise: syncPromise };
    return syncPromise;
  };

  useEffect(() => {
    realtimeClient.start();

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          await syncFirebaseUserToPostgres(currentUser);
        } catch (err) {
          console.error('Error syncing Google user to PostgreSQL:', err);
        }
      }
      setLoading(false);
    });

    const unsubPresence = realtimeClient.subscribe('user:updated', (ev: any) => {
      if (ev?.user) {
        setUserProfile((prev) => (prev && prev.uid === ev.user.uid ? ev.user : prev));
      }
    });

    return () => {
      unsubscribe();
      unsubPresence();
    };
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    setAuthError(null);
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password: pass }),
      });
      setAuthToken(res.token);
      setUserProfile(res.profile);
    } catch (err: any) {
      const msg = err?.message || 'Identifiants invalides ou compte introuvable.';
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const registerWithEmail = async (email: string, pass: string, name: string) => {
    setAuthError(null);
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password: pass,
          displayName: name.trim(),
        }),
      });
      setAuthToken(res.token);
      setUserProfile(res.profile);
    } catch (err: any) {
      const msg = err?.message || 'Échec de la création du compte.';
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setUser(cred.user);
      await syncFirebaseUserToPostgres(cred.user);
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setAuthError('Connexion Google impossible. Vérifiez vos identifiants.');
      }
      throw err;
    }
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      if (auth.currentUser) {
        await signOut(auth);
      }
      setAuthToken(null);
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
    } catch {
      return false;
    }
  };

  const enableSmsMfa = async (phone: string): Promise<void> => {
    if (!userProfile) return;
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

  const loginAsDemoAdmin = async () => {
    await loginAsTestProfile('admin_globalopportunity287');
  };

  const loginAsDemoMember = async () => {
    await loginAsTestProfile('member_demo_lucas');
  };

  const loginAsTestProfile = async (profileUid: string) => {
    setAuthError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ uid: profileUid }),
      });
      setAuthToken(res.token);
      setUserProfile(res.profile);
    } catch (err: any) {
      setAuthError(err?.message || 'Impossible de charger le profil de test.');
      throw err;
    } finally {
      setLoading(false);
    }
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
