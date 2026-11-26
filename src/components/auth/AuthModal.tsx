import React, { useState } from 'react';
import { Mail, Lock, User, ArrowRight, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth, ADMIN_EMAIL } from '../../context/AuthContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'login' | 'register';
  onOpenMfaModal?: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  defaultTab = 'login',
  onOpenMfaModal,
}: AuthModalProps) {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    authError,
    clearAuthError,
    loginAsDemoAdmin,
    loginAsDemoMember,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'login' | 'register'>(defaultTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    setIsSubmitting(true);

    try {
      if (activeTab === 'login') {
        await loginWithEmail(email, password);
      } else {
        if (!displayName.trim()) {
          setLocalError('Veuillez entrer votre nom complet.');
          setIsSubmitting(false);
          return;
        }
        await registerWithEmail(email, password, displayName);
      }
      onClose();
    } catch (err: any) {
      setLocalError(err.message || 'Une erreur est survenue lors de l’authentification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    clearAuthError();
    setIsSubmitting(true);
    try {
      await loginWithGoogle();
      onClose();
    } catch (err: any) {
      setLocalError('Connexion Google annulée ou indisponible.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoAdmin = async () => {
    setIsSubmitting(true);
    try {
      await loginAsDemoAdmin();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoMember = async () => {
    setIsSubmitting(true);
    try {
      await loginAsDemoMember();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 md:p-8 my-8">
        
        {/* LOGO AGORALINK CENTRÉ JUSTE AU-DESSUS DU SÉLECTEUR D'ONGLETS */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative group mb-3">
            <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 opacity-25 blur-md group-hover:opacity-40 transition duration-300"></div>
            <img
              src="/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp"
              alt="AgoraLink"
              className="relative w-20 h-20 md:w-24 md:h-24 object-contain rounded-2xl shadow-sm drop-shadow-md"
            />
          </div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900">AgoraLink</h2>
          <p className="text-xs text-slate-500 mt-1 max-w-xs">
            Le réseau social moderne, vibrant et sécurisé par Firebase
          </p>
        </div>

        {/* SÉLECTEUR D'ONGLETS ("Se connecter" / "Créer un compte") */}
        <div className="flex items-center p-1 bg-slate-100 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setLocalError(null);
              clearAuthError();
            }}
            className={`flex-1 py-2 text-xs md:text-sm font-semibold rounded-lg transition-all ${
              activeTab === 'login'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Se connecter
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              setLocalError(null);
              clearAuthError();
            }}
            className={`flex-1 py-2 text-xs md:text-sm font-semibold rounded-lg transition-all ${
              activeTab === 'register'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Créer un compte
          </button>
        </div>

        {/* ERROR MESSAGE DISPLAY */}
        {(localError || authError) && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localError || authError}</span>
          </div>
        )}

        {/* FORM */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {activeTab === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom complet
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  required
                  placeholder="Ex: Alexandre Bernard"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Adresse e-mail
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="email"
                required
                placeholder="votre.email@exemple.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
              />
            </div>
            {email.toLowerCase().trim() === ADMIN_EMAIL && (
              <p className="text-[11px] text-amber-600 font-medium mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Adresse de l'Administrateur AgoraLink détectée
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Mot de passe
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-sm rounded-xl shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            {isSubmitting ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <>
                <span>{activeTab === 'login' ? 'Se connecter' : 'Créer mon compte'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* SEPARATOR */}
        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200"></div>
          </div>
          <div className="relative flex justify-center text-xs text-slate-400 uppercase">
            <span className="bg-white px-3 font-medium">Ou continuer avec</span>
          </div>
        </div>

        {/* GOOGLE SIGN IN */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isSubmitting}
          className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm rounded-xl border border-slate-200 shadow-2xs flex items-center justify-center gap-3 transition"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Connexion rapide Google</span>
        </button>

        {/* DEMO FAST TESTING BAR */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 text-center">
            Accès démo & Profils de test (1-clic)
          </p>
          <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto no-scrollbar p-1">
            <button
              type="button"
              onClick={handleDemoAdmin}
              className="p-2 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 border border-blue-200 text-left transition col-span-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-700">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                  <span>Admin Principal AgoraLink</span>
                </div>
                <span className="text-[9px] bg-amber-400 text-amber-950 font-bold px-1.5 py-0.2 rounded-full">
                  Admin
                </span>
              </div>
              <p className="text-[10px] text-slate-500 truncate mt-0.5">
                {ADMIN_EMAIL}
              </p>
            </button>

            {/* THE 6 REALISTIC PROFILES */}
            {[
              { uid: 'user_sarah_kabila', name: 'Sarah Kabila', city: 'Kinshasa', role: 'Designer' },
              { uid: 'user_david_mukendi', name: 'David Mukendi', city: 'Lubumbashi', role: 'Dev Tech' },
              { uid: 'user_claire_ndiaye', name: 'Claire Ndiaye', city: 'Dakar', role: 'Coach Marketing' },
              { uid: 'user_marc_mbemba', name: 'Marc Mbemba', city: 'Brazzaville', role: 'Photographe' },
              { uid: 'user_amina_diallo', name: 'Amina Diallo', city: 'Abidjan', role: 'Finance' },
              { uid: 'user_junior_tshibangu', name: 'Junior Tshibangu', city: 'Goma', role: 'Étudiant & Créateur' },
            ].map((p) => (
              <button
                key={p.uid}
                type="button"
                onClick={async () => {
                  setIsSubmitting(true);
                  try {
                    const { loginAsTestProfile } = useAuth as any;
                  } catch {}
                  // Direct test switcher
                  const target = (await import('../../firebase/seedRealisticCommunity')).TEST_PROFILES.find((x) => x.uid === p.uid);
                  if (target) {
                    await (await import('../../firebase/firestoreService')).syncUserProfile(target);
                    window.location.reload();
                  }
                  onClose();
                }}
                className="p-2 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-left transition"
              >
                <p className="text-[11px] font-bold text-slate-800 truncate">{p.name}</p>
                <p className="text-[9px] text-slate-400 truncate">{p.city} · {p.role}</p>
              </button>
            ))}
          </div>
        </div>

        {/* CLOSE BUTTON */}
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-2 text-xs font-medium text-slate-400 hover:text-slate-600 text-center transition"
        >
          Continuer en tant que visiteur
        </button>
      </div>
    </div>
  );
}
