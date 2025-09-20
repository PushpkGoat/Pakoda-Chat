// Chat-specific functionality and utilities
class ChatHandler {
  constructor() {
    this.messageQueue = [];
    this.isProcessingQueue = false;
    this.messageCache = new Map();
    this.lastSeenMessages = new Set();
  }

  // Enhanced message formatting
  formatMessage(text) {
    if (!text) return '';
    
    return text
      // Basic markdown
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/__(.*?)__/g, '<u>$1</u>')
      .replace(/~~(.*?)~~/g, '<del>$1</del>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      
      // Links
      .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      
      // Line breaks
      .replace(/\n/g, '<br>')
      
      // Emojis (basic ones)
      .replace(/:smile:/g, '😊')
      .replace(/:heart:/g, '❤️')
      .replace(/:thumbs_up:/g, '👍')
      .replace(/:fire:/g, '🔥')
      .replace(/:rocket:/g, '🚀');
  }

  // Message mention detection
  detectMentions(text, users) {
    let formattedText = text;
    
    Object.values(users).forEach(user => {
      const mention = `@${user.username}`;
      const regex = new RegExp(mention, 'gi');
      formattedText = formattedText.replace(regex, `<span class="mention">${mention}</span>`);
    });
    
    return formattedText;
  }

  // Auto-scroll management
  shouldAutoScroll(container) {
    const threshold = 100; // pixels from bottom
    return container.scrollTop + container.clientHeight >= container.scrollHeight - threshold;
  }

  scrollToBottom(container, smooth = true) {
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto'
    });
  }

  // Message queuing for rate limiting
  queueMessage(message) {
    this.messageQueue.push(message);
    this.processMessageQueue();
  }

  async processMessageQueue() {
    if (this.isProcessingQueue || this.messageQueue.length === 0) return;
    
    this.isProcessingQueue = true;
    
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      
      try {
        await firebaseHelper.sendMessage(app.currentRoom, message);
        // Small delay to prevent rate limiting
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error('Failed to send queued message:', error);
        // Re-queue the message for retry
        this.messageQueue.unshift(message);
        break;
      }
    }
    
    this.isProcessingQueue = false;
  }

  // Message search and filtering
  searchMessages(messages, query) {
    const normalizedQuery = query.toLowerCase();
    
    return messages.filter(message => 
      message.text?.toLowerCase().includes(normalizedQuery) ||
      message.username?.toLowerCase().includes(normalizedQuery)
    );
  }

  filterMessagesByUser(messages, userId) {
    return messages.filter(message => message.userId === userId);
  }

  filterMessagesByTimeRange(messages, startTime, endTime) {
    return messages.filter(message => {
      const messageTime = message.timestamp?.seconds * 1000 || 0;
      return messageTime >= startTime && messageTime <= endTime;
    });
  }

  // Message status tracking
  markMessageAsSeen(messageId, userId) {
    this.lastSeenMessages.add(messageId);
    
    // Update read receipt in Firebase
    if (messageId && userId) {
      firebaseHelper.markMessageRead(app.currentRoom, messageId, userId);
    }
  }

  // Notification system
  shouldShowNotification(message) {
    // Don't notify for own messages
    if (message.userId === app.currentUser?.id) return false;
    
    // Don't notify if page is visible
    if (!document.hidden) return false;
    
    // Don't notify for old messages
    const messageTime = message.timestamp?.seconds * 1000 || Date.now();
    const timeDiff = Date.now() - messageTime;
    if (timeDiff > 30000) return false; // 30 seconds
    
    return true;
  }

  showDesktopNotification(message) {
    if (!('Notification' in window)) return;
    
    if (Notification.permission === 'granted') {
      const notification = new Notification(`Pakoda Chat - ${message.username}`, {
        body: message.text || 'Sent a media file',
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        tag: 'pakoda-chat',
        renotify: true
      });
      
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
      
      // Auto-close after 5 seconds
      setTimeout(() => notification.close(), 5000);
    }
  }

  requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        console.log('Notification permission:', permission);
      });
    }
  }

  // Message export/import
  exportMessages(messages, format = 'json') {
    switch (format) {
      case 'json':
        return JSON.stringify(messages, null, 2);
      
      case 'txt':
        return messages.map(msg => {
          const timestamp = msg.timestamp ? 
            new Date(msg.timestamp.seconds * 1000).toLocaleString() : 
            'Unknown time';
          return `[${timestamp}] ${msg.username}: ${msg.text || '[Media]'}`;
        }).join('\n');
      
      case 'csv':
        const headers = 'Timestamp,Username,Message,Type\n';
        const rows = messages.map(msg => {
          const timestamp = msg.timestamp ? 
            new Date(msg.timestamp.seconds * 1000).toISOString() : '';
          const text = (msg.text || '').replace(/"/g, '""');
          const type = msg.media ? msg.media.type : 'text';
          return `"${timestamp}","${msg.username}","${text}","${type}"`;
        }).join('\n');
        return headers + rows;
      
      default:
        return this.exportMessages(messages, 'json');
    }
  }

  downloadExport(data, filename, mimeType) {
    const blob = new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  }

  // Message analytics
  getMessageStats(messages) {
    const stats = {
      total: messages.length,
      users: {},
      mediaCount: 0,
      averageLength: 0,
      timeRange: { start: null, end: null }
    };
    
    let totalLength = 0;
    
    messages.forEach(msg => {
      // User stats
      if (!stats.users[msg.userId]) {
        stats.users[msg.userId] = {
          username: msg.username,
          messageCount: 0,
          totalLength: 0
        };
      }
      stats.users[msg.userId].messageCount++;
      
      // Text length
      const textLength = msg.text ? msg.text.length : 0;
      stats.users[msg.userId].totalLength += textLength;
      totalLength += textLength;
      
      // Media count
      if (msg.media) stats.mediaCount++;
      
      // Time range
      if (msg.timestamp) {
        const time = msg.timestamp.seconds * 1000;
        if (!stats.timeRange.start || time < stats.timeRange.start) {
          stats.timeRange.start = time;
        }
        if (!stats.timeRange.end || time > stats.timeRange.end) {
          stats.timeRange.end = time;
        }
      }
    });
    
    stats.averageLength = messages.length > 0 ? totalLength / messages.length : 0;
    
    return stats;
  }

  // Keyboard shortcuts
  handleKeyboardShortcuts(event) {
    const isCtrlOrCmd = event.ctrlKey || event.metaKey;
    
    // Ctrl/Cmd + Enter: Send message
    if (isCtrlOrCmd && event.key === 'Enter') {
      event.preventDefault();
      app.sendMessage();
      return;
    }
    
    // Ctrl/Cmd + K: Focus search
    if (isCtrlOrCmd && event.key === 'k') {
      event.preventDefault();
      // Focus search input if available
      return;
    }
    
    // Escape: Clear input or close modals
    if (event.key === 'Escape') {
      const activeModal = document.querySelector('.modal.active');
      if (activeModal) {
        activeModal.classList.remove('active');
      } else {
        document.getElementById('message-input').value = '';
      }
      return;
    }
  }

  // Auto-complete for mentions
  setupAutoComplete() {
    const messageInput = document.getElementById('message-input');
    let mentionPopup = null;
    
    messageInput.addEventListener('input', (e) => {
      const value = e.target.value;
      const cursorPos = e.target.selectionStart;
      const textBeforeCursor = value.substring(0, cursorPos);
      const mentionMatch = textBeforeCursor.match(/@(\w*)$/);
      
      if (mentionMatch) {
        const query = mentionMatch[1].toLowerCase();
        const matchingUsers = Object.values(app.activeUsers)
          .filter(user => user.username.toLowerCase().startsWith(query))
          .slice(0, 5);
        
        if (matchingUsers.length > 0) {
          this.showMentionPopup(matchingUsers, mentionMatch[0], cursorPos - mentionMatch[0].length);
        } else {
          this.hideMentionPopup();
        }
      } else {
        this.hideMentionPopup();
      }
    });
    
    messageInput.addEventListener('keydown', (e) => {
      if (mentionPopup && mentionPopup.style.display !== 'none') {
        const items = mentionPopup.querySelectorAll('.mention-item');
        const selected = mentionPopup.querySelector('.mention-item.selected');
        let selectedIndex = Array.from(items).indexOf(selected);
        
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          selectedIndex = (selectedIndex + 1) % items.length;
          this.selectMentionItem(items, selectedIndex);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          selectedIndex = selectedIndex <= 0 ? items.length - 1 : selectedIndex - 1;
          this.selectMentionItem(items, selectedIndex);
        } else if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          if (selected) selected.click();
        } else if (e.key === 'Escape') {
          this.hideMentionPopup();
        }
      }
    });
  }

  showMentionPopup(users, mentionText, startPos) {
    this.hideMentionPopup();
    
    const messageInput = document.getElementById('message-input');
    const popup = document.createElement('div');
    popup.className = 'mention-popup';
    popup.style.cssText = `
      position: absolute;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius);
      max-height: 200px;
      overflow-y: auto;
      z-index: 1000;
      box-shadow: var(--shadow);
    `;
    
    users.forEach((user, index) => {
      const item = document.createElement('div');
      item.className = `mention-item ${index === 0 ? 'selected' : ''}`;
      item.style.cssText = `
        padding: 0.5rem;
        cursor: pointer;
        transition: var(--transition);
        ${index === 0 ? 'background: var(--bg-tertiary);' : ''}
      `;
      item.innerHTML = `
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <div style="width: 24px; height: 24px; border-radius: 50%; background: ${user.color}; 
                      display: flex; align-items: center; justify-content: center; color: white; 
                      font-size: 0.8rem; font-weight: bold;">
            ${user.username.charAt(0).toUpperCase()}
          </div>
          <span>${user.username}</span>
        </div>
      `;
      
      item.addEventListener('click', () => {
        this.insertMention(user.username, mentionText, startPos);
        this.hideMentionPopup();
      });
      
      popup.appendChild(item);
    });
    
    // Position popup
    const inputRect = messageInput.getBoundingClientRect();
    popup.style.left = inputRect.left + 'px';
    popup.style.top = (inputRect.top - popup.offsetHeight - 5) + 'px';
    
    document.body.appendChild(popup);
    this.mentionPopup = popup;
  }

  hideMentionPopup() {
    if (this.mentionPopup) {
      document.body.removeChild(this.mentionPopup);
      this.mentionPopup = null;
    }
  }

  selectMentionItem(items, index) {
    items.forEach(item => item.classList.remove('selected'));
    items[index].classList.add('selected');
    items[index].style.background = 'var(--bg-tertiary)';
  }

  insertMention(username, mentionText, startPos) {
    const messageInput = document.getElementById('message-input');
    const value = messageInput.value;
    const newValue = value.substring(0, startPos) + 
                    `@${username} ` + 
                    value.substring(startPos + mentionText.length);
    
    messageInput.value = newValue;
    messageInput.focus();
    
    // Set cursor position after the mention
    const newPos = startPos + username.length + 2;
    messageInput.setSelectionRange(newPos, newPos);
  }

  // Initialize all chat features
  initialize() {
    this.requestNotificationPermission();
    this.setupAutoComplete();
    
    // Add keyboard shortcut listener
    document.addEventListener('keydown', this.handleKeyboardShortcuts.bind(this));
  }
}

// Initialize chat handler
const chatHandler = new ChatHandler();
window.chatHandler = chatHandler;