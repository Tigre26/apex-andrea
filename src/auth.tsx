import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { checkAccess } from './lib/db';

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'denied'; user: User }
  | { status: 'ok'; user: User };

const Ctx = createContext<AuthState>({ status: 'loading' });
const OK_KEY = 'apex:access-ok';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  useEffect(
    () =>
      onAuthStateChanged(auth, async (user) => {
        if (!user) return setState({ status: 'signedOut' });
        // Già entrato altre volte da qui: apro subito l'app e controllo l'accesso in sottofondo (avvio più veloce).
        const known = localStorage.getItem(OK_KEY) === user.uid;
        setState(known ? { status: 'ok', user } : { status: 'loading' });
        const access = await checkAccess(user.uid);
        if (access === 'ok') localStorage.setItem(OK_KEY, user.uid);
        else localStorage.removeItem(OK_KEY);
        if (!known || access !== 'ok') setState(access === 'ok' ? { status: 'ok', user } : { status: 'denied', user });
      }),
    [],
  );
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Utente autenticato (da usare solo dentro le pagine protette). */
export function useUser(): User {
  const s = useAuth();
  if (s.status !== 'ok') throw new Error('Utente non autenticato');
  return s.user;
}

export async function login() {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider);
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      throw e;
    }
  }
}

export const logout = () => signOut(auth);

/** Solo con gli emulatori: accesso con un utente Google finto, senza popup. */
export async function loginEmulator(email = 'test@example.com') {
  const token = JSON.stringify({ sub: 'apex-' + email, email, email_verified: true, name: 'Utente di prova' });
  await signInWithCredential(auth, GoogleAuthProvider.credential(token));
}
