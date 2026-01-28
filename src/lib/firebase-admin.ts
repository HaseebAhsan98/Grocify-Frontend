import admin from 'firebase-admin';

let initialized = false;

const ensureInitialized = () => {
  if (!initialized && !admin.apps.length) {
    // Handle private key - Vercel stores it with literal \n that needs to be converted
    // The key might come with escaped \\n or literal newlines depending on how it was set
    let privateKey = process.env.FIREBASE_PRIVATE_KEY || '';

    // Replace escaped newlines with actual newlines
    if (privateKey.includes('\\n')) {
      privateKey = privateKey.replace(/\\n/g, '\n');
    }

    const serviceAccount = {
      projectId: process.env.FIREBASE_PROJECT_ID,
      privateKey: privateKey,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    };

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
      projectId: process.env.FIREBASE_PROJECT_ID,
    });

    initialized = true;
    console.log('Firebase Admin SDK initialized successfully');
  }
};

export const initializeFirebase = () => {
  ensureInitialized();
};

export const getDb = () => {
  ensureInitialized();
  return admin.firestore();
};

export const getAuth = () => {
  ensureInitialized();
  return admin.auth();
};

// For convenience, create instances that auto-initialize
export const db = new Proxy({} as admin.firestore.Firestore, {
  get: (target, prop) => {
    const firestore = getDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (firestore as any)[prop];
  }
});

export const auth = new Proxy({} as admin.auth.Auth, {
  get: (target, prop) => {
    const authInstance = getAuth();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (authInstance as any)[prop];
  }
});

export { admin };
