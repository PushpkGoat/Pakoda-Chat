// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCKmtDdoeUbjCNjl5N5T52EmZNE0PD-cvY",
  authDomain: "pakodas-chat.firebaseapp.com",
  projectId: "pakodas-chat",
  storageBucket: "pakodas-chat.firebasestorage.app",
  messagingSenderId: "991426647989",
  appId: "1:991426647989:web:99ac81a5f751ffecbeebfc",
  measurementId: "G-QB1XY961Q5"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const storage = firebase.storage();

// Firebase helper functions
class FirebaseHelper {
  constructor() {
    this.roomRef = null;
    this.unsubscribes = [];
  }

  // Initialize room reference
  initRoom(roomId) {
    this.roomRef = db.collection('rooms').doc(roomId);
    return this.roomRef;
  }

  // Clean up all listeners
  cleanup() {
    this.unsubscribes.forEach(unsubscribe => unsubscribe());
    this.unsubscribes = [];
  }

  // Add user to room
  async addUser(roomId, userId, username) {
    const roomRef = this.initRoom(roomId);
    
    // Check current user count
    const roomDoc = await roomRef.get();
    const users = roomDoc.exists ? (roomDoc.data().users || {}) : {};
    
    if (Object.keys(users).length >= 3 && !users[userId]) {
      throw new Error('Room is full. Maximum 3 users allowed.');
    }
    
    await roomRef.set({
      users: {
        ...users,
        [userId]: {
          username,
          joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
          active: true
        }
      }
    }, { merge: true });
  }

  // Remove user from room
  async removeUser(roomId, userId) {
    if (this.roomRef) {
      await this.roomRef.update({
        [`users.${userId}.active`]: false,
        [`users.${userId}.leftAt`]: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  }

  // Send message
  async sendMessage(roomId, message) {
    const messagesRef = this.roomRef.collection('messages');
    await messagesRef.add({
      ...message,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  // Listen to messages
  listenToMessages(roomId, callback) {
    const messagesRef = this.roomRef.collection('messages');
    const unsubscribe = messagesRef
      .orderBy('timestamp')
      .onSnapshot(snapshot => {
        const messages = [];
        snapshot.forEach(doc => {
          messages.push({ id: doc.id, ...doc.data() });
        });
        callback(messages);
      });
    
    this.unsubscribes.push(unsubscribe);
    return unsubscribe;
  }

  // Listen to users
  listenToUsers(callback) {
    if (!this.roomRef) return;
    
    const unsubscribe = this.roomRef.onSnapshot(doc => {
      if (doc.exists) {
        const data = doc.data();
        callback(data.users || {});
      }
    });
    
    this.unsubscribes.push(unsubscribe);
    return unsubscribe;
  }

  // Update typing status
  async updateTyping(roomId, userId, isTyping) {
    if (!this.roomRef) return;
    
    await this.roomRef.update({
      [`typing.${userId}`]: isTyping ? {
        isTyping: true,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
      } : firebase.firestore.FieldValue.delete()
    });
  }

  // Listen to typing indicators
  listenToTyping(callback) {
    if (!this.roomRef) return;
    
    const unsubscribe = this.roomRef.onSnapshot(doc => {
      if (doc.exists) {
        const data = doc.data();
        callback(data.typing || {});
      }
    });
    
    this.unsubscribes.push(unsubscribe);
    return unsubscribe;
  }

  // Update message read status
  async markMessageRead(roomId, messageId, userId) {
    const messageRef = this.roomRef.collection('messages').doc(messageId);
    await messageRef.update({
      [`readBy.${userId}`]: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  // Add reaction to message
  async addReaction(roomId, messageId, emoji, userId) {
    const messageRef = this.roomRef.collection('messages').doc(messageId);
    await messageRef.update({
      [`reactions.${emoji}.${userId}`]: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  // Upload file to storage
  async uploadFile(file, path) {
    const storageRef = storage.ref().child(path);
    const snapshot = await storageRef.put(file);
    const downloadURL = await snapshot.ref.getDownloadURL();
    return downloadURL;
  }

  // Game state management
  async updateGameState(roomId, gameType, gameState) {
    await this.roomRef.update({
      [`games.${gameType}`]: gameState
    });
  }

  listenToGameState(gameType, callback) {
    if (!this.roomRef) return;
    
    const unsubscribe = this.roomRef.onSnapshot(doc => {
      if (doc.exists) {
        const data = doc.data();
        const games = data.games || {};
        callback(games[gameType] || null);
      }
    });
    
    this.unsubscribes.push(unsubscribe);
    return unsubscribe;
  }

  // YouTube sync
  async updateYouTubeState(roomId, state) {
    await this.roomRef.update({
      youtube: {
        ...state,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
      }
    });
  }

  listenToYouTubeState(callback) {
    if (!this.roomRef) return;
    
    const unsubscribe = this.roomRef.onSnapshot(doc => {
      if (doc.exists) {
        const data = doc.data();
        callback(data.youtube || null);
      }
    });
    
    this.unsubscribes.push(unsubscribe);
    return unsubscribe;
  }
}

// Export instance
window.firebaseHelper = new FirebaseHelper();