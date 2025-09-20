// Media Handling System
class MediaHandler {
  constructor() {
    this.currentRoom = null;
    this.currentUserId = null;
    this.isRecording = false;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    
    this.init();
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Media upload buttons
    document.getElementById('image-btn').addEventListener('click', () => {
      document.getElementById('image-input').click();
    });
    
    document.getElementById('video-btn').addEventListener('click', () => {
      document.getElementById('video-input').click();
    });
    
    document.getElementById('voice-btn').addEventListener('click', this.toggleVoiceRecording.bind(this));
    
    // File input handlers
    const imageInput = document.getElementById('image-input');
    const videoInput = document.getElementById('video-input');
    
    // Remove existing listeners to prevent duplicates
    imageInput.removeEventListener('change', this.handleImageUpload);
    videoInput.removeEventListener('change', this.handleVideoUpload);
    
    // Add listeners
    imageInput.addEventListener('change', this.handleImageUpload.bind(this));
    videoInput.addEventListener('change', this.handleVideoUpload.bind(this));
  }

  initialize(roomId, userId) {
    this.currentRoom = roomId;
    this.currentUserId = userId;
  }

  async handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    // Clear input immediately to prevent double uploads
    e.target.value = '';
    
    // Validate file
    if (!file.type.startsWith('image/')) {
      this.showError('Please select a valid image file.');
      return;
    }
    
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      this.showError('Image file is too large. Maximum size is 50MB.');
      return;
    }
    
    try {
      this.showUploadProgress('Uploading image...');
      
      // Create object URL for immediate preview
      const objectURL = URL.createObjectURL(file);
      
      // Send message with image
      const message = {
        userId: this.currentUserId,
        username: app.currentUser.username,
        text: '',
        media: {
          type: 'image',
          url: objectURL,
          name: file.name,
          size: file.size
        },
        readBy: {
          [this.currentUserId]: firebase.firestore.FieldValue.serverTimestamp()
        }
      };
      
      await firebaseHelper.sendMessage(this.currentRoom, message);
      
      this.hideUploadProgress();
      
    } catch (error) {
      console.error('Image upload failed:', error);
      this.showError('Failed to upload image. Please try again.');
      this.hideUploadProgress();
    }
  }

  async handleVideoUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    // Clear input immediately to prevent double uploads
    e.target.value = '';
    
    // Validate file
    if (!file.type.startsWith('video/')) {
      this.showError('Please select a valid video file.');
      return;
    }
    
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      this.showError('Video file is too large. Maximum size is 50MB.');
      return;
    }
    
    try {
      this.showUploadProgress('Uploading video...');
      
      // Create object URL for immediate preview
      const objectURL = URL.createObjectURL(file);
      
      // Send message with video
      const message = {
        userId: this.currentUserId,
        username: app.currentUser.username,
        text: '',
        media: {
          type: 'video',
          url: objectURL,
          name: file.name,
          size: file.size
        },
        readBy: {
          [this.currentUserId]: firebase.firestore.FieldValue.serverTimestamp()
        }
      };
      
      await firebaseHelper.sendMessage(this.currentRoom, message);
      
      this.hideUploadProgress();
      
    } catch (error) {
      console.error('Video upload failed:', error);
      this.showError('Failed to upload video. Please try again.');
      this.hideUploadProgress();
    }
  }

  async toggleVoiceRecording() {
    if (this.isRecording) {
      this.stopVoiceRecording();
    } else {
      this.startVoiceRecording();
    }
  }

  async startVoiceRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 44100 
        } 
      });
      
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      this.recordedChunks = [];
      
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };
      
      this.mediaRecorder.onstop = () => {
        this.processVoiceRecording();
        stream.getTracks().forEach(track => track.stop());
      };
      
      this.mediaRecorder.start();
      this.isRecording = true;
      
      // Update UI
      const voiceBtn = document.getElementById('voice-btn');
      voiceBtn.classList.add('recording');
      voiceBtn.innerHTML = '<i class="fas fa-stop"></i>';
      voiceBtn.title = 'Stop Recording';
      
      // Add visual feedback
      this.showRecordingIndicator();
      
    } catch (error) {
      console.error('Failed to start voice recording:', error);
      this.showError('Failed to access microphone. Please check permissions.');
    }
  }

  stopVoiceRecording() {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
      this.isRecording = false;
      
      // Update UI
      const voiceBtn = document.getElementById('voice-btn');
      voiceBtn.classList.remove('recording');
      voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
      voiceBtn.title = 'Voice Message';
      
      this.hideRecordingIndicator();
    }
  }

  async processVoiceRecording() {
    if (this.recordedChunks.length === 0) return;
    
    try {
      const blob = new Blob(this.recordedChunks, { type: 'audio/webm' });
      const objectURL = URL.createObjectURL(blob);
      
      // Calculate duration (approximate)
      const audio = new Audio(objectURL);
      
      // Send message with voice recording immediately
      const message = {
        userId: this.currentUserId,
        username: app.currentUser.username,
        text: '',
        media: {
          type: 'voice',
          url: objectURL,
          duration: '0:00', // Will be updated when audio loads
          size: blob.size
        },
        readBy: {
          [this.currentUserId]: firebase.firestore.FieldValue.serverTimestamp()
        }
      };
      
      await firebaseHelper.sendMessage(this.currentRoom, message);
      
      // Clear recorded chunks
      this.recordedChunks = [];
      
    } catch (error) {
      console.error('Failed to process voice recording:', error);
      this.showError('Failed to send voice message. Please try again.');
    }
  }

  playVoiceMessage(url) {
    const audio = document.getElementById('voice-playback');
    audio.src = url;
    audio.play().catch(error => {
      console.error('Failed to play voice message:', error);
    });
  }

  showRecordingIndicator() {
    const indicator = document.createElement('div');
    indicator.id = 'recording-indicator';
    indicator.className = 'recording-indicator';
    indicator.innerHTML = `
      <div class="recording-dot"></div>
      <span>Recording...</span>
    `;
    indicator.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: var(--error-color);
      color: white;
      padding: 1rem 2rem;
      border-radius: var(--border-radius);
      display: flex;
      align-items: center;
      gap: 0.5rem;
      z-index: 1000;
      box-shadow: var(--shadow-hover);
    `;
    
    const style = document.createElement('style');
    style.textContent = `
      .recording-dot {
        width: 12px;
        height: 12px;
        background: white;
        border-radius: 50%;
        animation: pulse 1s infinite;
      }
    `;
    document.head.appendChild(style);
    
    document.body.appendChild(indicator);
  }

  hideRecordingIndicator() {
    const indicator = document.getElementById('recording-indicator');
    if (indicator) {
      document.body.removeChild(indicator);
    }
  }

  showUploadProgress(message) {
    const progress = document.createElement('div');
    progress.id = 'upload-progress';
    progress.className = 'upload-progress';
    progress.innerHTML = `
      <div class="upload-spinner"></div>
      <span>${message}</span>
    `;
    progress.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: var(--bg-secondary);
      color: var(--text-primary);
      padding: 1rem;
      border-radius: var(--border-radius);
      border: 1px solid var(--border-color);
      display: flex;
      align-items: center;
      gap: 0.5rem;
      z-index: 1001;
      animation: slideInRight 0.3s ease;
    `;
    
    const style = document.createElement('style');
    style.textContent = `
      .upload-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid var(--border-color);
        border-top: 2px solid var(--accent-color);
        border-radius: 50%;
        animation: spin 1s linear infinite;
      }
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
    `;
    document.head.appendChild(style);
    
    document.body.appendChild(progress);
  }

  hideUploadProgress() {
    const progress = document.getElementById('upload-progress');
    if (progress) {
      document.body.removeChild(progress);
    }
  }

  showError(message) {
    const error = document.createElement('div');
    error.className = 'media-error';
    error.textContent = message;
    error.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: var(--error-color);
      color: white;
      padding: 1rem;
      border-radius: var(--border-radius);
      z-index: 1001;
      animation: slideInRight 0.3s ease;
    `;
    
    document.body.appendChild(error);
    
    setTimeout(() => {
      if (document.body.contains(error)) {
        document.body.removeChild(error);
      }
    }, 5000);
  }

  formatDuration(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  }

  // File size formatting
  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  cleanup() {
    if (this.isRecording) {
      this.stopVoiceRecording();
    }
    
    if (this.mediaRecorder) {
      this.mediaRecorder = null;
    }
    
    this.recordedChunks = [];
    this.currentRoom = null;
    this.currentUserId = null;
  }
}

// Initialize media handler
const mediaHandler = new MediaHandler();
window.mediaHandler = mediaHandler;