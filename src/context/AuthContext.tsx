import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { onValue, ref } from 'firebase/database';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { PortalRoleId } from '../data/rolesConfig';
import { auth, authPersistenceReady, rtdb } from '../lib/firebase';
import { getUserProfile } from '../services/institutionService';
import {
  mapFirebaseAuthErrorToBengali,
  normalizeDbRoleToPortalId,
  type DbUserProfile,
} from '../utils/authRoles';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: DbUserProfile | null;
  roleId: PortalRoleId | null;
  isAuthenticated: boolean;
  loading: boolean;
  authError: string;
  clearAuthError: () => void;
  loginWithEmail: (email: string, password: string) => Promise<PortalRoleId>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function validateAccountStatus(status: DbUserProfile['status']): string | null {
  if (!status || status === 'Active') return null;
  if (status === 'Blocked') {
    return 'আপনার অ্যাকাউন্টটি ব্লক করা হয়েছে। অধ্যক্ষ বা অ্যাডমিনের সাথে যোগাযোগ করুন।';
  }
  if (status === 'Disabled' || status === 'Inactive') {
    return 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অধ্যক্ষ বা অ্যাডমিনের সাথে যোগাযোগ করুন।';
  }
  if (status === 'Denied') {
    return 'আপনার অ্যাকাউন্টের অ্যাক্সেস প্রত্যাখ্যান বা বাতিল করা হয়েছে। অধ্যক্ষের সাথে যোগাযোগ করুন।';
  }
  if (status === 'Pending' || status === 'PendingVerification') {
    return 'আপনার অ্যাকাউন্টটি এখনো অনুমোদনের অপেক্ষায় (Pending) রয়েছে। সক্রিয় না হওয়া পর্যন্ত লগইন করা যাবে না।';
  }
  if (status === 'Locked') {
    return 'আপনার অ্যাকাউন্টটি বর্তমানে লকড রয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।';
  }
  return 'আপনার অ্যাকাউন্টটি সক্রিয় নয়। অধ্যক্ষ বা অ্যাডমিনের সাথে যোগাযোগ করুন।';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DbUserProfile | null>(null);
  const [roleId, setRoleId] = useState<PortalRoleId | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const hydrateUserSession = useCallback(async (user: User): Promise<PortalRoleId> => {
    const fetchedProfile = await getUserProfile(user.uid);
    const normalizedRole = normalizeDbRoleToPortalId(fetchedProfile?.role);

    if (!fetchedProfile || !normalizedRole) {
      await signOut(auth);
      setFirebaseUser(null);
      setProfile(null);
      setRoleId(null);
      const msg =
        'এই অ্যাকাউন্টের জন্য এখনো কোনো অনুমোদিত ভূমিকা নির্ধারিত নেই। অ্যাডমিন বা অধ্যক্ষের সাথে যোগাযোগ করুন।';
      setAuthError(msg);
      throw new Error(msg);
    }

    const statusError = validateAccountStatus(fetchedProfile.status);
    if (statusError) {
      await signOut(auth);
      setFirebaseUser(null);
      setProfile(null);
      setRoleId(null);
      setAuthError(statusError);
      throw new Error(statusError);
    }

    setFirebaseUser(user);
    setProfile(fetchedProfile);
    setRoleId(normalizedRole);
    setAuthError('');
    return normalizedRole;
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    authPersistenceReady.finally(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (!active) return;

        if (!user) {
          setFirebaseUser(null);
          setProfile(null);
          setRoleId(null);
          setLoading(false);
          return;
        }

        try {
          await hydrateUserSession(user);
        } catch (err) {
          if (!active) return;
          if (err instanceof Error && !('code' in err)) {
            // Already signed out and error message set in hydrateUserSession
          } else {
            const code =
              err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
                ? err.code
                : undefined;
            await signOut(auth).catch(() => {});
            setFirebaseUser(null);
            setProfile(null);
            setRoleId(null);
            setAuthError(mapFirebaseAuthErrorToBengali(code));
          }
        } finally {
          if (active) setLoading(false);
        }
      });
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [hydrateUserSession]);

  // Real-time session revocation guard: if Principal blocks/disables/denies/removes a logged-in account,
  // immediately sign them out and clear session state.
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const userRef = ref(rtdb, `users/${uid}`);
    const unsub = onValue(
      userRef,
      (snap) => {
        if (!snap.exists()) {
          void signOut(auth).catch(() => {});
          setFirebaseUser(null);
          setProfile(null);
          setRoleId(null);
          setAuthError('আপনার অ্যাকাউন্টটি অপসারণ করা হয়েছে। পুনরায় অধ্যক্ষের সাথে যোগাযোগ করুন।');
          return;
        }
        const liveProfile = snap.val() as DbUserProfile;
        const statusError = validateAccountStatus(liveProfile.status);
        if (statusError) {
          void signOut(auth).catch(() => {});
          setFirebaseUser(null);
          setProfile(null);
          setRoleId(null);
          setAuthError(statusError);
          return;
        }
        setProfile((prev) => {
          if (
            prev &&
            prev.status === liveProfile.status &&
            prev.role === liveProfile.role &&
            prev.name === liveProfile.name &&
            prev.photoUrl === liveProfile.photoUrl
          ) {
            return prev;
          }
          return liveProfile;
        });
      },
      () => {
        // Ignore transient read errors
      }
    );
    return unsub;
  }, [firebaseUser]);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<PortalRoleId> => {
      setAuthError('');
      await authPersistenceReady;
      try {
        const credential = await signInWithEmailAndPassword(
          auth,
          email.trim().toLowerCase(),
          password
        );
        return await hydrateUserSession(credential.user);
      } catch (err) {
        if (err instanceof Error && !('code' in err)) {
          throw err;
        }
        const code =
          err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
            ? err.code
            : undefined;
        const msg = mapFirebaseAuthErrorToBengali(code);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [hydrateUserSession]
  );

  const logout = useCallback(async () => {
    setAuthError('');
    if (auth.currentUser) {
      await signOut(auth);
    }
    setFirebaseUser(null);
    setProfile(null);
    setRoleId(null);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(''), []);

  const isAuthenticated = Boolean(firebaseUser && roleId);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        roleId,
        isAuthenticated,
        loading,
        authError,
        clearAuthError,
        loginWithEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
