// auth.js — Google ile giriş ve çıkış
import { app } from './firebase-config.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const auth = getAuth(app);

// Giriş durumu her değiştiğinde (giriş, çıkış, sayfa açılışı) geriCagri(kullanici) çalışır.
// Giriş yoksa kullanici null gelir.
export function girisiIzle(geriCagri) {
  return onAuthStateChanged(auth, geriCagri);
}

export function googleIleGir() {
  const saglayici = new GoogleAuthProvider();
  saglayici.setCustomParameters({ prompt: 'select_account' }); // her seferinde hesap seçtir
  return signInWithPopup(auth, saglayici);
}

export function cikisYap() {
  return signOut(auth);
}
