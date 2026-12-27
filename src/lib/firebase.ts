import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

/**
 * Public Firebase web client configuration for the Academia project.
 * Environment variables (VITE_FIREBASE_*) can override these values if needed.
 * Note: Web client keys identify the Firebase project and are not private server secrets.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyB3kHSmCGQ1ykHGje22wg61XBOtZMVxFJQ',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'final-vendor.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://final-vendor-default-rtdb.firebaseio.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'final-vendor',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'final-vendor.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '873408232921',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID || '1:873408232921:web:660f0d908cb4528c47adc8',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-MCYQHKK02J',
};

const existingPrimary = getApps().find((a) => a.name === '[DEFAULT]');
export const firebaseApp: FirebaseApp = existingPrimary ?? initializeApp(firebaseConfig);
export const auth: Auth = getAuth(firebaseApp);
export const authPersistenceReady: Promise<void> = setPersistence(
  auth,
  browserLocalPersistence
).catch(() => {});
export const rtdb: Database = getDatabase(firebaseApp);

const PROVISIONER_APP_NAME = 'principal-provisioner';

/**
 * Secondary Firebase App instance used ONLY when the Super Admin creates a Principal's
 * Auth account during institution approval. Using a named secondary instance prevents
 * Firebase from replacing the currently logged-in Super Admin's session.
 */
export function getProvisionerAuth(): Auth {
  const existing = getApps().find((a) => a.name === PROVISIONER_APP_NAME);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, PROVISIONER_APP_NAME);
  return getAuth(secondaryApp);
}
