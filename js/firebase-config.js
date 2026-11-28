// firebase-config.js — sitenin hangi Firebase projesine bağlanacağını söyler.
// Bu bilgiler gizli değildir (her web sitesinde tarayıcıdan görülebilir).
// Veriyi koruyan şey firestore.rules dosyasındaki güvenlik kurallarıdır.
//
// Firebase kitaplığının sürümü: 13.4.0 (Firebase konsolunun "script etiketi" örneğinden, 28 Kasım 2026).
// Sürümü değiştirirsen bu dosyada, auth.js'de ve db.js'de aynı numarayı yaz.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyDBUtZbT1XpZGrXni4CMOJYL_Oyxgz1b7w',
  authDomain: 'istikamet-b432f.firebaseapp.com',
  projectId: 'istikamet-b432f',
  storageBucket: 'istikamet-b432f.firebasestorage.app',
  messagingSenderId: '505949991989',
  appId: '1:505949991989:web:1e81537d01c330df6b6d7c',
};

export const app = initializeApp(firebaseConfig);
