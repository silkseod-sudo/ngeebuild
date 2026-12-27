import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  signOut as fbSignOut,
  onAuthStateChanged as fbOnAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  getDocs,
  limit,
} from 'firebase/firestore';
import type { UserProfile } from '../types';

import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const googleProvider = new GoogleAuthProvider();

export async function loginWithGoogle() {
  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (err: any) {
    console.warn('Google sign-in popup prevented or canceled, falling back to mock session:', err);
    return null;
  }
}

export async function loginWithEmail(email: string, pass: string) {
  try {
    const res = await signInWithEmailAndPassword(auth, email, pass);
    return res.user;
  } catch {
    // If user does not exist, try creating
    try {
      const res = await createUserWithEmailAndPassword(auth, email, pass);
      return res.user;
    } catch (e: any) {
      console.warn('Email sign-in failed:', e);
      throw e;
    }
  }
}

export async function loginAsGuest() {
  try {
    const res = await signInAnonymously(auth);
    return res.user;
  } catch (err) {
    console.warn('Anonymous login error, returning mock guest:', err);
    return null;
  }
}

export async function logoutUser() {
  try {
    await fbSignOut(auth);
  } catch (err) {
    console.error('Sign out error:', err);
  }
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return fbOnAuthStateChanged(auth, callback);
}

// User Profile sync
export async function syncUserProfile(user: User): Promise<UserProfile> {
  const isSuperAdminEmail = user.email === 'ezzaheni@gmail.com';
  const defaultProfile: UserProfile = {
    uid: user.uid,
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Engineer'),
    email: user.email || 'guest@ngeebuild.dev',
    photoUrl: user.photoURL || undefined,
    role: isSuperAdminEmail ? 'super_admin' : 'free',
    status: 'active',
    planId: isSuperAdminEmail ? 'plan_unlimited' : 'plan_starter',
    credits: isSuperAdminEmail ? 999999 : 500,
  };

  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfile>;
      return {
        ...defaultProfile,
        ...data,
        role: isSuperAdminEmail ? 'super_admin' : data.role || defaultProfile.role,
      };
    } else {
      await setDoc(ref, {
        ...defaultProfile,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return defaultProfile;
    }
  } catch (err) {
    console.warn('Firestore user profile offline, using memory state:', err);
    return defaultProfile;
  }
}
