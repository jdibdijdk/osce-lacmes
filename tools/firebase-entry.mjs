// Ponto de entrada do pacote vendor/firebase.js (gerado por tools/build-vendor.mjs).
// Só exporta o que o app realmente usa, para manter o arquivo pequeno.
export { initializeApp, deleteApp } from 'firebase/app';
export {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile, connectAuthEmulator,
} from 'firebase/auth';
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc, deleteDoc, onSnapshot,
  query, where, limit, writeBatch, documentId,
} from 'firebase/firestore';
export {
  getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject, connectStorageEmulator,
} from 'firebase/storage';
