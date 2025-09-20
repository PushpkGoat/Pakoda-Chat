// WebRTC Voice Calling System
class WebRTCHandler {
  constructor() {
    this.peer = null;
    this.currentCall = null;
    this.currentUser = null;
    this.activeUsers = {};
    this.localStream = null;
    this.isCallActive = false;
    this.isMuted = false;
    
    this.init();
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Voice call button
    document.getElementById('voice-call-btn').addEventListener('click', this.startVoiceCall.bind(this));
    
    // Call control buttons
    document.getElementById('mute-btn').addEventListener('click', this.toggleMute.bind(this));
    document.getElementById('end-call-btn').addEventListener('click', this.endCall.bind(this));
  }

  async initialize(user) {
    this.currentUser = user;
    
    try {
      // Initialize PeerJS
      this.peer = new Peer(user.id, {
        host: 'peerjs-server.com',
        port: 443,
        secure: true,
        path: '/',
        debug: 1
      });
      
      this.peer.on('open', (id) => {
        console.log('PeerJS connected with ID:', id);
      });
      
      this.peer.on('call', this.handleIncomingCall.bind(this));
      
      this.peer.on('error', (error) => {
        console.error('PeerJS error:', error);
        this.showCallStatus('Connection error. Please try again.');
      });
      
    } catch (error) {
      console.error('Failed to initialize WebRTC:', error);
    }
  }

  updateActiveUsers(users) {
    this.activeUsers = users;
  }

  async startVoiceCall() {
    if (!this.currentUser || !this.currentUser.id) {
      this.showCallStatus('User not properly initialized. Please try again.');
      return;
    }
    
    if (this.isCallActive) {
      this.showCallModal();
      return;
    }
    
    try {
      // Get user media
      this.localStream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 44100
        } 
      });
      
      this.isCallActive = true;
      this.showCallModal();
      this.updateCallStatus('Connecting...');
      
      // Call all other active users
      Object.keys(this.activeUsers).forEach(userId => {
        if (userId !== this.currentUser.id) {
          this.callUser(userId);
        }
      });
      
      this.updateCallParticipants();
      
    } catch (error) {
      console.error('Failed to start voice call:', error);
      this.showCallStatus('Failed to access microphone. Please check permissions.');
    }
  }

  callUser(userId) {
    if (!this.peer || !this.localStream) return;
    
    const call = this.peer.call(userId, this.localStream);
    this.currentCall = call;
    
    call.on('stream', (remoteStream) => {
      this.playRemoteStream(remoteStream, userId);
    });
    
    call.on('close', () => {
      this.handleCallClose(userId);
    });
    
    call.on('error', (error) => {
      console.error('Call error:', error);
      this.handleCallClose(userId);
    });
  }

  handleIncomingCall(call) {
    if (!this.isCallActive) {
      // Auto-answer incoming calls
      this.isCallActive = true;
      this.showCallModal();
    }
    
    // Answer with local stream or get it first
    if (this.localStream) {
      call.answer(this.localStream);
    } else {
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(stream => {
          this.localStream = stream;
          call.answer(stream);
          this.updateCallParticipants();
        })
        .catch(error => {
          console.error('Failed to get media for incoming call:', error);
          call.close();
        });
    }
    
    call.on('stream', (remoteStream) => {
      this.playRemoteStream(remoteStream, call.peer);
    });
    
    call.on('close', () => {
      this.handleCallClose(call.peer);
    });
    
    this.currentCall = call;
    this.updateCallStatus('Connected');
  }

  playRemoteStream(stream, userId) {
    // Create audio element for remote stream
    let audioElement = document.getElementById(`audio-${userId}`);
    if (!audioElement) {
      audioElement = document.createElement('audio');
      audioElement.id = `audio-${userId}`;
      audioElement.autoplay = true;
      audioElement.style.display = 'none';
      document.body.appendChild(audioElement);
    }
    
    audioElement.srcObject = stream;
    this.updateCallStatus('Connected');
    
    // Add voice activity detection
    this.detectVoiceActivity(stream, userId);
  }

  detectVoiceActivity(stream, userId) {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    
    source.connect(analyser);
    analyser.fftSize = 256;
    
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const detectActivity = () => {
      analyser.getByteFrequencyData(dataArray);
      
      // Calculate average volume
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        sum += dataArray[i];
      }
      const average = sum / bufferLength;
      
      // Update UI based on voice activity
      const participantElement = document.querySelector(`[data-user-id="${userId}"]`);
      if (participantElement) {
        if (average > 10) { // Adjust threshold as needed
          participantElement.classList.add('speaking');
        } else {
          participantElement.classList.remove('speaking');
        }
      }
      
      if (this.isCallActive) {
        requestAnimationFrame(detectActivity);
      }
    };
    
    detectActivity();
  }

  toggleMute() {
    if (!this.localStream) return;
    
    this.isMuted = !this.isMuted;
    
    this.localStream.getAudioTracks().forEach(track => {
      track.enabled = !this.isMuted;
    });
    
    const muteBtn = document.getElementById('mute-btn');
    muteBtn.classList.toggle('muted', this.isMuted);
    muteBtn.innerHTML = this.isMuted ? '<i class="fas fa-microphone-slash"></i>' : '<i class="fas fa-microphone"></i>';
    
    this.updateCallStatus(this.isMuted ? 'Muted' : 'Connected');
  }

  endCall() {
    this.isCallActive = false;
    
    // Close current call
    if (this.currentCall) {
      this.currentCall.close();
      this.currentCall = null;
    }
    
    // Stop local stream
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }
    
    // Remove remote audio elements
    Object.keys(this.activeUsers).forEach(userId => {
      const audioElement = document.getElementById(`audio-${userId}`);
      if (audioElement) {
        audioElement.remove();
      }
    });
    
    // Hide call modal
    this.hideCallModal();
    
    // Reset mute state
    this.isMuted = false;
    const muteBtn = document.getElementById('mute-btn');
    muteBtn.classList.remove('muted');
    muteBtn.innerHTML = '<i class="fas fa-microphone"></i>';
  }

  handleCallClose(userId) {
    console.log(`Call closed with user: ${userId}`);
    
    // Remove audio element
    const audioElement = document.getElementById(`audio-${userId}`);
    if (audioElement) {
      audioElement.remove();
    }
    
    // Update participants
    this.updateCallParticipants();
  }

  showCallModal() {
    const modal = document.getElementById('voice-call-modal');
    modal.classList.add('active');
  }

  hideCallModal() {
    const modal = document.getElementById('voice-call-modal');
    modal.classList.remove('active');
  }

  updateCallParticipants() {
    const participantsContainer = document.getElementById('call-participants');
    participantsContainer.innerHTML = '';
    
    // Add current user
    const currentUserDiv = document.createElement('div');
    currentUserDiv.className = 'call-participant';
    currentUserDiv.dataset.userId = this.currentUser.id;
    currentUserDiv.innerHTML = `
      <div class="call-avatar" style="background-color: ${this.currentUser.color}">
        ${this.currentUser.username.charAt(0).toUpperCase()}
      </div>
      <span>${this.currentUser.username} (You)</span>
    `;
    participantsContainer.appendChild(currentUserDiv);
    
    // Add other users
    Object.entries(this.activeUsers).forEach(([userId, user]) => {
      if (userId !== this.currentUser.id) {
        const userDiv = document.createElement('div');
        userDiv.className = 'call-participant';
        userDiv.dataset.userId = userId;
        userDiv.innerHTML = `
          <div class="call-avatar" style="background-color: ${user.color}">
            ${user.username.charAt(0).toUpperCase()}
          </div>
          <span>${user.username}</span>
        `;
        participantsContainer.appendChild(userDiv);
      }
    });
  }

  updateCallStatus(status) {
    const statusElement = document.getElementById('call-status');
    if (statusElement) {
      statusElement.textContent = status;
    }
  }

  showCallStatus(message) {
    // Show temporary status message
    const statusDiv = document.createElement('div');
    statusDiv.className = 'call-status-toast';
    statusDiv.textContent = message;
    statusDiv.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: var(--bg-secondary);
      color: var(--text-primary);
      padding: 1rem;
      border-radius: var(--border-radius);
      border: 1px solid var(--border-color);
      z-index: 1001;
      animation: slideInRight 0.3s ease;
    `;
    
    document.body.appendChild(statusDiv);
    
    setTimeout(() => {
      if (document.body.contains(statusDiv)) {
        document.body.removeChild(statusDiv);
      }
    }, 3000);
  }

  cleanup() {
    this.endCall();
    
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
  }
}

// Initialize WebRTC handler
const webrtcHandler = new WebRTCHandler();
window.webrtcHandler = webrtcHandler;