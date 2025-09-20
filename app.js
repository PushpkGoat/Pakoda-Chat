// Main Application Controller
class PakodaChat {
  constructor() {
    this.currentUser = null;
    this.currentRoom = null;
    this.activeUsers = {};
    this.isTyping = false;
    this.typingTimeout = null;
    this.theme = localStorage.getItem('pakoda-theme') || 'matrix';
    
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.applyTheme(this.theme);
    this.setupAutoResize();
  }

  setupEventListeners() {
    // Login form
    document.getElementById('login-form').addEventListener('submit', this.handleLogin.bind(this));
    
    // Leave room
    document.getElementById('leave-btn').addEventListener('click', this.handleLeave.bind(this));
    
    // Theme toggle
    document.getElementById('theme-toggle').addEventListener('click', this.showThemeModal.bind(this));
    
    // Tab switching
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', this.switchTab.bind(this));
    });
    
    // Message input
    const messageInput = document.getElementById('message-input');
    messageInput.addEventListener('keypress', this.handleKeyPress.bind(this));
    messageInput.addEventListener('input', this.handleTyping.bind(this));
    messageInput.addEventListener('blur', this.stopTyping.bind(this));
    
    // Send button
    document.getElementById('send-btn').addEventListener('click', this.sendMessage.bind(this));
    
    // Close modals
    document.addEventListener('click', this.handleModalClose.bind(this));
    
    // Theme selection
    document.querySelectorAll('.theme-option').forEach(option => {
      option.addEventListener('click', this.handleThemeSelect.bind(this));
    });
    
    // Window beforeunload
    window.addEventListener('beforeunload', this.handleBeforeUnload.bind(this));
  }

  async handleLogin(e) {
    e.preventDefault();
    
    const roomInput = document.getElementById('room-input');
    const usernameInput = document.getElementById('username-input');
    const errorDiv = document.getElementById('login-error');
    const joinBtn = document.getElementById('join-btn');
    
    const roomName = roomInput.value.trim();
    const username = usernameInput.value.trim();
    
    if (!roomName || !username) {
      this.showError('Please fill in all fields.');
      return;
    }
    
    if (username.length > 20) {
      this.showError('Username must be 20 characters or less.');
      return;
    }
    
    joinBtn.disabled = true;
    joinBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Joining...';
    errorDiv.textContent = '';
    
    try {
      // Generate user ID
      this.currentUser = {
        id: this.generateUserId(),
        username: username,
        color: this.getUserColor(0) // Will be updated based on room position
      };
      
      this.currentRoom = roomName.toLowerCase().replace(/[^a-z0-9]/g, '');
      
      // Try to join room
      await firebaseHelper.addUser(this.currentRoom, this.currentUser.id, username);
      
      // Initialize chat
      await this.initializeChat();
      
      // Switch to chat screen
      this.switchScreen('chat');
      
    } catch (error) {
      console.error('Login error:', error);
      this.showError(error.message || 'Failed to join room. Please try again.');
    } finally {
      joinBtn.disabled = false;
      joinBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Join Room';
    }
  }

  showError(message) {
    const errorDiv = document.getElementById('login-error');
    errorDiv.textContent = message;
    setTimeout(() => {
      errorDiv.textContent = '';
    }, 5000);
  }

  async initializeChat() {
    try {
      // Set room title
      document.getElementById('room-title').textContent = `Room: ${this.currentRoom}`;
      
      // Listen to users
      firebaseHelper.listenToUsers(this.handleUsersUpdate.bind(this));
      
      // Listen to messages
      firebaseHelper.listenToMessages(this.currentRoom, this.handleMessagesUpdate.bind(this));
      
      // Listen to typing indicators
      firebaseHelper.listenToTyping(this.handleTypingUpdate.bind(this));
      
      // Initialize other components
      if (window.mediaHandler) {
        mediaHandler.init(this.currentRoom, this.currentUser.id);
      }
      
      if (window.webrtcHandler) {
        webrtcHandler.initialize(this.currentUser);
      }
      
      if (window.gamesHandler) {
        gamesHandler.init(this.currentRoom, this.currentUser.id);
      }
      
      if (window.youtubeHandler) {
        youtubeHandler.init(this.currentRoom);
      }
      
      if (window.tenorHandler) {
        tenorHandler.initialize(this.currentRoom, this.currentUser.id);
      }
      
      // Set connection status
      this.updateConnectionStatus(true);
      
      console.log('Chat initialized successfully');
      
    } catch (error) {
      console.error('Failed to initialize chat:', error);
      this.showError('Failed to initialize chat. Please try again.');
    }
  }

  handleUsersUpdate(users) {
    this.activeUsers = {};
    const activeUsersContainer = document.getElementById('active-users');
    activeUsersContainer.innerHTML = '';
    
    let userIndex = 0;
    Object.entries(users).forEach(([userId, userData]) => {
      if (userData.active) {
        this.activeUsers[userId] = {
          ...userData,
          color: this.getUserColor(userIndex)
        };
        
        // Update current user color if needed
        if (userId === this.currentUser.id) {
          this.currentUser.color = this.getUserColor(userIndex);
        }
        
        // Create user indicator
        const userIndicator = document.createElement('div');
        userIndicator.className = 'user-indicator';
        userIndicator.innerHTML = `
          <div class="user-dot" style="background-color: ${this.getUserColor(userIndex)}"></div>
          <span>${userData.username}</span>
        `;
        activeUsersContainer.appendChild(userIndicator);
        
        userIndex++;
      }
    });
    
    // Update WebRTC with active users
    if (window.webrtcHandler) {
      webrtcHandler.updateActiveUsers(this.activeUsers);
    }
  }

  handleMessagesUpdate(messages) {
    const messagesContainer = document.getElementById('messages');
    messagesContainer.innerHTML = '';
    
    messages.forEach(message => {
      this.displayMessage(message);
    });
    
    // Auto-scroll to bottom
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  displayMessage(message) {
    const messagesContainer = document.getElementById('messages');
    const messageElement = document.createElement('div');
    messageElement.className = `message ${message.userId === this.currentUser.id ? 'own' : ''}`;
    messageElement.dataset.messageId = message.id;
    
    const user = this.activeUsers[message.userId] || { 
      username: message.username || 'Unknown User', 
      color: '#666' 
    };
    
    const timestamp = message.timestamp ? 
      new Date(message.timestamp.seconds * 1000).toLocaleTimeString() : 
      'now';
    
    messageElement.innerHTML = `
      <div class="user-avatar" style="background-color: ${user.color}">
        ${user.username.charAt(0).toUpperCase()}
      </div>
      <div class="message-content">
        <div class="message-header">
          <span class="username" style="color: ${user.color}">${user.username}</span>
          <span class="timestamp">${timestamp}</span>
        </div>
        <div class="message-text">${this.formatMessageText(message.text)}</div>
        ${this.renderMessageMedia(message)}
        ${this.renderMessageReactions(message)}
        ${this.renderReadReceipts(message)}
      </div>
    `;
    
    // Add click handler for reactions
    messageElement.addEventListener('dblclick', (e) => {
      if (e.target.closest('.message-content')) {
        this.showReactionPicker(message.id, e.clientX, e.clientY);
      }
    });
    
    messagesContainer.appendChild(messageElement);
  }

  formatMessageText(text) {
    if (!text) return '';
    
    // Basic text formatting
    return text
      .replace(/\n/g, '<br>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code>$1</code>');
  }

  renderMessageMedia(message) {
    if (!message.media) return '';
    
    switch (message.media.type) {
      case 'image':
        return `<div class="message-media"><img src="${message.media.url}" alt="Image" loading="lazy"></div>`;
      case 'video':
        return `<div class="message-media"><video src="${message.media.url}" controls></video></div>`;
      case 'gif':
        return `<div class="message-media"><img src="${message.media.url}" alt="${message.media.title || 'GIF'}" loading="lazy" class="gif-message"></div>`;
      case 'voice':
        return `<div class="voice-message">
          <button class="voice-play-btn" onclick="mediaHandler.playVoiceMessage('${message.media.url}')">
            <i class="fas fa-play"></i>
          </button>
          <div class="voice-waveform">
            <div class="waveform-bar" style="left: 10%; animation-delay: 0s;"></div>
            <div class="waveform-bar" style="left: 20%; animation-delay: 0.1s;"></div>
            <div class="waveform-bar" style="left: 30%; animation-delay: 0.2s;"></div>
            <div class="waveform-bar" style="left: 40%; animation-delay: 0.3s;"></div>
            <div class="waveform-bar" style="left: 50%; animation-delay: 0.4s;"></div>
          </div>
          <span class="voice-duration">${message.media.duration || '0:00'}</span>
        </div>`;
      default:
        return '';
    }
  }

  renderMessageReactions(message) {
    if (!message.reactions) return '';
    
    const reactions = [];
    Object.entries(message.reactions).forEach(([emoji, users]) => {
      const userCount = Object.keys(users).length;
      const hasReacted = users[this.currentUser.id];
      reactions.push(`
        <span class="reaction ${hasReacted ? 'own-reaction' : ''}" 
              data-emoji="${emoji}" 
              onclick="app.toggleReaction('${message.id}', '${emoji}')">
          ${emoji} ${userCount}
        </span>
      `);
    });
    
    return reactions.length ? `<div class="message-reactions">${reactions.join('')}</div>` : '';
  }

  renderReadReceipts(message) {
    if (!message.readBy || message.userId === this.currentUser.id) return '';
    
    const receipts = [];
    Object.entries(this.activeUsers).forEach(([userId, user]) => {
      if (userId !== message.userId) {
        const hasRead = message.readBy[userId];
        receipts.push(`<div class="read-receipt ${hasRead ? 'read' : ''}" title="${user.username}"></div>`);
      }
    });
    
    return receipts.length ? `<div class="read-receipts">${receipts.join('')}</div>` : '';
  }

  handleTypingUpdate(typingData) {
    const typingIndicator = document.getElementById('typing-indicator');
    const typingUsers = [];
    
    Object.entries(typingData).forEach(([userId, data]) => {
      if (userId !== this.currentUser.id && data.isTyping) {
        const user = this.activeUsers[userId];
        if (user) {
          typingUsers.push(user.username);
        }
      }
    });
    
    if (typingUsers.length > 0) {
      typingIndicator.innerHTML = `
        ${typingUsers.join(', ')} ${typingUsers.length === 1 ? 'is' : 'are'} typing
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
      `;
    } else {
      typingIndicator.innerHTML = '';
    }
  }

  handleKeyPress(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.sendMessage();
    }
  }

  handleTyping() {
    if (!this.isTyping) {
      this.isTyping = true;
      firebaseHelper.updateTyping(this.currentRoom, this.currentUser.id, true);
    }
    
    clearTimeout(this.typingTimeout);
    this.typingTimeout = setTimeout(() => {
      this.stopTyping();
    }, 2000);
  }

  stopTyping() {
    if (this.isTyping) {
      this.isTyping = false;
      firebaseHelper.updateTyping(this.currentRoom, this.currentUser.id, false);
    }
    clearTimeout(this.typingTimeout);
  }

  async sendMessage() {
    const messageInput = document.getElementById('message-input');
    const text = messageInput.value.trim();
    
    if (!text) return;
    
    const message = {
      userId: this.currentUser.id,
      username: this.currentUser.username,
      text: text,
      readBy: {
        [this.currentUser.id]: firebase.firestore.FieldValue.serverTimestamp()
      }
    };
    
    try {
      await firebaseHelper.sendMessage(this.currentRoom, message);
      messageInput.value = '';
      this.stopTyping();
      this.autoResizeTextarea(messageInput);
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  }

  async toggleReaction(messageId, emoji) {
    try {
      await firebaseHelper.addReaction(this.currentRoom, messageId, emoji, this.currentUser.id);
    } catch (error) {
      console.error('Failed to add reaction:', error);
    }
  }

  showReactionPicker(messageId, x, y) {
    // Simple reaction picker - you could enhance this
    const emojis = ['👍', '❤️', '😂', '😮', '😢', '😡'];
    const picker = document.createElement('div');
    picker.className = 'reaction-picker';
    picker.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius);
      padding: 0.5rem;
      display: flex;
      gap: 0.25rem;
      z-index: 1000;
    `;
    
    emojis.forEach(emoji => {
      const btn = document.createElement('button');
      btn.textContent = emoji;
      btn.style.cssText = `
        background: none;
        border: none;
        font-size: 1.2rem;
        cursor: pointer;
        padding: 0.25rem;
        border-radius: var(--border-radius-small);
        transition: var(--transition);
      `;
      btn.addEventListener('click', () => {
        this.toggleReaction(messageId, emoji);
        document.body.removeChild(picker);
      });
      picker.appendChild(btn);
    });
    
    document.body.appendChild(picker);
    
    // Remove picker after 3 seconds or on click outside
    setTimeout(() => {
      if (document.body.contains(picker)) {
        document.body.removeChild(picker);
      }
    }, 3000);
  }

  switchTab(e) {
    const tabName = e.target.dataset.tab;
    
    // Update tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    e.target.classList.add('active');
    
    // Update tab content
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.add('active');
  }

  handleLeave() {
    if (confirm('Are you sure you want to leave the room?')) {
      this.cleanup();
      this.switchScreen('login');
    }
  }

  showThemeModal() {
    const modal = document.getElementById('theme-modal');
    modal.classList.add('active');
  }

  handleModalClose(e) {
    if (e.target.classList.contains('modal')) {
      e.target.classList.remove('active');
    }
  }

  handleThemeSelect(e) {
    const theme = e.currentTarget.dataset.theme;
    this.applyTheme(theme);
    document.getElementById('theme-modal').classList.remove('active');
  }

  applyTheme(theme) {
    document.body.className = `${theme}-theme`;
    this.theme = theme;
    localStorage.setItem('pakoda-theme', theme);
  }

  setupAutoResize() {
    const messageInput = document.getElementById('message-input');
    messageInput.addEventListener('input', () => this.autoResizeTextarea(messageInput));
  }

  autoResizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
  }

  switchScreen(screenName) {
    document.querySelectorAll('.screen').forEach(screen => {
      screen.classList.remove('active');
    });
    document.getElementById(`${screenName}-screen`).classList.add('active');
  }

  updateConnectionStatus(connected) {
    const indicator = document.getElementById('connection-indicator');
    const text = document.getElementById('connection-text');
    
    if (connected) {
      indicator.classList.remove('disconnected');
      text.textContent = 'Connected';
    } else {
      indicator.classList.add('disconnected');
      text.textContent = 'Disconnected';
    }
  }

  generateUserId() {
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
  }

  getUserColor(index) {
    const colors = [
      'var(--user-1)',
      'var(--user-2)', 
      'var(--user-3)'
    ];
    return colors[index % colors.length];
  }

  async cleanup() {
    try {
      if (this.currentRoom && this.currentUser) {
        await firebaseHelper.removeUser(this.currentRoom, this.currentUser.id);
      }
      
      firebaseHelper.cleanup();
      
      if (window.webrtcHandler) {
        webrtcHandler.cleanup();
      }
      
      if (window.mediaHandler) {
        mediaHandler.cleanup();
      }
      
      if (window.tenorHandler) {
        tenorHandler.cleanup();
      }
      
      this.currentUser = null;
      this.currentRoom = null;
      this.activeUsers = {};
      
    } catch (error) {
      console.error('Cleanup error:', error);
    }
  }

  handleBeforeUnload() {
    this.cleanup();
  }
}

// Initialize app
const app = new PakodaChat();