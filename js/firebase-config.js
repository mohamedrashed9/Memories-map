// js/firebase-config.js
// Where Adam's daily note is read from: the Firebase project's ID and its web API key (both from the Firebase
// console, Project settings > General > Your apps). Neither is a secret: the security rules decide what can be read.
// While these stay empty the app simply shows no note.

export const FIREBASE_PROJECT_ID = "your-firebase-project";
export const FIREBASE_API_KEY = "YOUR_FIREBASE_WEB_API_KEY";

// Adam's account (Firebase Authentication > Users), the admin: he holds the section locks and writes the note of the
// day. The shared memories and the chat can be read only by the two accounts of the app (see the Firestore rules).
export const ADAM_EMAIL = "adam@example.com";
