// YouTube Watch Together System
class YouTubeHandler {
  constructor() {
    this.player = null;
    this.currentRoom = null;
    this.isHost = false;
    this.isSyncing = false;
    this.lastSyncTime = 0;
    
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.loadYouTubeAPI();
  }

  setupEventListeners() {
    document.getElementById('youtube-load-btn').addEventListener('click', this.loadVideo.bind(this));
    
    // Auto-load video when URL is pasted
    document.getElementById('youtube-url').addEventListener('paste', (e) => {
      setTimeout(() => {
        const url = e.target.value.trim();
        if (url) {
          this.loadVideo();
        }
      }, 100);
    });
  }

  initialize(roomId) {
    this.currentRoom = roomId;
    
    // Listen to YouTube state changes
    firebaseHelper.listenToYouTubeState(this.handleYouTubeStateChange.bind(this));
  }

  loadYouTubeAPI() {
    // YouTube API is loaded via script tag in HTML
    window.onYouTubeIframeAPIReady = () => {
      console.log('YouTube API ready');
    };
  }

  async loadVideo() {
    const urlInput = document.getElementById('youtube-url');
    const url = urlInput.value.trim();
    
    if (!url) {
      this.showError('Please enter a YouTube URL');
      return;
    }
    
    const videoId = this.extractVideoId(url);
    if (!videoId) {
      this.showError('Invalid YouTube URL');
      return;
    }
    
    try {
      // Check if YouTube API is loaded
      if (typeof YT === 'undefined' || !YT.Player) {
        this.showError('YouTube API not loaded. Please try again.');
        return;
      }
      
      // Create or update player
      if (this.player && typeof this.player.loadVideoById === 'function') {
        this.player.loadVideoById(videoId);
      } else {
        this.createPlayer(videoId);
      }
      
      // Update room state
      const state = {
        videoId: videoId,
        url: url,
        action: 'load',
        time: 0,
        isPlaying: false,
        host: app.currentUser.id
      };
      
      await firebaseHelper.updateYouTubeState(this.currentRoom, state);
      
      this.isHost = true;
      this.showStatus('Video loaded successfully');
      
    } catch (error) {
      console.error('Failed to load video:', error);
      this.showError('Failed to load video');
    }
  }

  createPlayer(videoId) {
    if (typeof YT === 'undefined' || !YT.Player) {
      console.error('YouTube API not available');
      return;
    }
    
    this.player = new YT.Player('youtube-player', {
      height: '300',
      width: '100%',
      videoId: videoId,
      playerVars: {
        autoplay: 0,
        controls: 1,
        disablekb: 0,
        enablejsapi: 1,
        fs: 1,
        rel: 0
      },
      events: {
        onReady: this.onPlayerReady.bind(this),
        onStateChange: this.onPlayerStateChange.bind(this)
      }
    });
  }

  onPlayerReady(event) {
    console.log('YouTube player ready');
    
    // Sync with room state
    this.syncWithRoomState();
  }

  onPlayerStateChange(event) {
    if (this.isSyncing) return;
    
    const state = event.data;
    const currentTime = this.player.getCurrentTime();
    
    let action = '';
    let isPlaying = false;
    
    switch (state) {
      case YT.PlayerState.PLAYING:
        action = 'play';
        isPlaying = true;
        break;
      case YT.PlayerState.PAUSED:
        action = 'pause';
        isPlaying = false;
        break;
      case YT.PlayerState.ENDED:
        action = 'end';
        isPlaying = false;
        break;
    }
    
    if (action && this.isHost) {
      this.broadcastState(action, currentTime, isPlaying);
    }
  }

  async broadcastState(action, time, isPlaying) {
    const state = {
      videoId: this.getCurrentVideoId(),
      action: action,
      time: time,
      isPlaying: isPlaying,
      host: app.currentUser.id,
      timestamp: Date.now()
    };
    
    await firebaseHelper.updateYouTubeState(this.currentRoom, state);
  }

  handleYouTubeStateChange(state) {
    if (!state || !this.player) return;
    
    // Don't sync our own changes
    if (state.host === app.currentUser.id && Date.now() - state.timestamp < 1000) return;
    
    this.syncToState(state);
  }

  async syncToState(state) {
    this.isSyncing = true;
    
    try {
      // Load video if different
      const currentVideoId = this.getCurrentVideoId();
      if (currentVideoId !== state.videoId) {
        this.player.loadVideoById(state.videoId);
        await this.waitForVideoLoad();
      }
      
      // Sync playback position
      const currentTime = this.player.getCurrentTime();
      const timeDiff = Math.abs(currentTime - state.time);
      
      if (timeDiff > 2) { // Only seek if difference is significant
        this.player.seekTo(state.time, true);
      }
      
      // Sync play state
      const playerState = this.player.getPlayerState();
      
      if (state.isPlaying && playerState !== YT.PlayerState.PLAYING) {
        this.player.playVideo();
      } else if (!state.isPlaying && playerState === YT.PlayerState.PLAYING) {
        this.player.pauseVideo();
      }
      
      // Update host status
      this.isHost = (state.host === app.currentUser.id);
      this.updateSyncInfo(state);
      
    } catch (error) {
      console.error('Failed to sync video state:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  async syncWithRoomState() {
    // Get current room state and sync to it
    // This would typically involve getting the last known state
    // For now, we'll just update the sync info
    this.updateSyncInfo(null);
  }

  waitForVideoLoad() {
    return new Promise((resolve) => {
      const checkReady = () => {
        if (this.player.getPlayerState() !== YT.PlayerState.UNSTARTED) {
          resolve();
        } else {
          setTimeout(checkReady, 100);
        }
      };
      checkReady();
    });
  }

  getCurrentVideoId() {
    if (!this.player || !this.player.getVideoData) return null;
    return this.player.getVideoData().video_id;
  }

  extractVideoId(url) {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
      /youtube\.com\/v\/([^&\n?#]+)/
    ];
    
    for (let pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }
    
    return null;
  }

  updateSyncInfo(state) {
    const syncInfo = document.querySelector('.youtube-sync-info p');
    if (!syncInfo) return;
    
    if (state) {
      const hostUser = app.activeUsers[state.host];
      const hostName = hostUser ? hostUser.username : 'Unknown';
      syncInfo.innerHTML = `
        Video synced across all users • Host: ${hostName}
        ${this.isHost ? ' (You are controlling)' : ''}
      `;
    } else {
      syncInfo.textContent = 'Video synced across all users in the room';
    }
  }

  showStatus(message) {
    const status = document.createElement('div');
    status.className = 'youtube-status';
    status.textContent = message;
    status.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: var(--success-color);
      color: var(--bg-primary);
      padding: 1rem;
      border-radius: var(--border-radius);
      z-index: 1001;
      animation: slideInRight 0.3s ease;
    `;
    
    document.body.appendChild(status);
    
    setTimeout(() => {
      if (document.body.contains(status)) {
        document.body.removeChild(status);
      }
    }, 3000);
  }

  showError(message) {
    const error = document.createElement('div');
    error.className = 'youtube-error';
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

  cleanup() {
    if (this.player) {
      this.player.destroy();
      this.player = null;
    }
    
    this.currentRoom = null;
    this.isHost = false;
    this.isSyncing = false;
  }
}

// Initialize YouTube handler
const youtubeHandler = new YouTubeHandler();
window.youtubeHandler = youtubeHandler;