// Configuration web du projet Firebase « xlibris-d609f ».
// Elle identifie le projet sans donner d'accès : ce sont les règles Firestore (firestore.rules) qui protègent les données.
export const firebaseConfig = {
  apiKey: 'AIzaSyAPFWcBVUHTbz9izY7MfoSJPBnHqf2g5TM',
  authDomain: 'xlibris-d609f.firebaseapp.com',
  projectId: 'xlibris-d609f',
  storageBucket: 'xlibris-d609f.firebasestorage.app',
  messagingSenderId: '1015769470251',
  appId: '1:1015769470251:web:36740f5cd406f30804a16e',
};

// Compte administrateur : gère la liste des comptes autorisés (config/acces). Doit être identique dans firestore.rules.
export const ADMIN_UID = 'nmSexk9XjVaFTSERdA13oHBVw333';
