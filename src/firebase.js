import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyASBdtt7LJSOHNM_cZZTj5EFMlLswsYZqc",
  authDomain: "school-ec4a8.firebaseapp.com",
  databaseURL: "https://school-ec4a8-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "school-ec4a8",
  storageBucket: "school-ec4a8.firebasestorage.app",
  messagingSenderId: "153790109934",
  appId: "1:153790109934:web:e73e824ae40ed5e5837bff"
};
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app);
export const storage = getStorage(app);
