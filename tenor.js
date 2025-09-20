// Tenor GIF Integration
class TenorHandler {
  constructor() {
    this.apiKey = 'AIzaSyAyimkuYQYF_FXVALexPuGQctUWRURdCYQ'; // Tenor API key
    this.baseUrl = 'https://tenor.googleapis.com/v2';
    this.currentRoom = null;
    this.currentUserId = null;
    this.isGifPickerOpen = false;
    
    this.init();
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
    // GIF button
    document.getElementById('gif-btn').addEventListener('click', this.toggleGifPicker.bind(this));
    
    // Close GIF picker when clicking outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.gif-picker') && !e.target.closest('#gif-btn')) {
        this.closeGifPicker();
      }
    });
  }

  initialize(roomId, userId) {
    this.currentRoom = roomId;
    this.currentUserId = userId;
  }

  async toggleGifPicker() {
    if (this.isGifPickerOpen) {
      this.closeGifPicker();
    } else {
      this.openGifPicker();
    }
  }

  async openGifPicker() {
    this.isGifPickerOpen = true;
    
    // Create GIF picker modal
    const picker = document.createElement('div');
    picker.className = 'gif-picker';
    picker.innerHTML = `
      <div class="gif-picker-content">
        <div class="gif-picker-header">
          <input type="text" id="gif-search" placeholder="Search GIFs..." class="gif-search-input">
          <button id="gif-close" class="gif-close-btn">
            <i class="fas fa-times"></i>
          </button>
        </div>
        <div class="gif-categories">
          <button class="gif-category-btn active" data-category="trending">Trending</button>
          <button class="gif-category-btn" data-category="happy">Happy</button>
          <button class="gif-category-btn" data-category="sad">Sad</button>
          <button class="gif-category-btn" data-category="excited">Excited</button>
          <button class="gif-category-btn" data-category="love">Love</button>
          <button class="gif-category-btn" data-category="funny">Funny</button>
        </div>
        <div class="gif-grid" id="gif-grid">
          <div class="gif-loading">
            <i class="fas fa-spinner fa-spin"></i>
            <span>Loading GIFs...</span>
          </div>
        </div>
      </div>
    `;
    
    // Style the picker
    picker.style.cssText = `
      position: fixed;
      bottom: 120px;
      right: 20px;
      width: 400px;
      height: 500px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius);
      box-shadow: var(--shadow-hover);
      z-index: 1000;
      display: flex;
      flex-direction: column;
      animation: slideInUp 0.3s ease;
    `;
    
    document.body.appendChild(picker);
    
    // Add event listeners
    picker.querySelector('#gif-close').addEventListener('click', this.closeGifPicker.bind(this));
    picker.querySelector('#gif-search').addEventListener('input', this.handleGifSearch.bind(this));
    
    // Category buttons
    picker.querySelectorAll('.gif-category-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        picker.querySelectorAll('.gif-category-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        this.loadGifsByCategory(e.target.dataset.category);
      });
    });
    
    // Load trending GIFs by default
    this.loadGifsByCategory('trending');
  }

  closeGifPicker() {
    const picker = document.querySelector('.gif-picker');
    if (picker) {
      picker.style.animation = 'slideOutDown 0.3s ease';
      setTimeout(() => {
        if (document.body.contains(picker)) {
          document.body.removeChild(picker);
        }
      }, 300);
    }
    this.isGifPickerOpen = false;
  }

  async handleGifSearch(e) {
    const query = e.target.value.trim();
    if (query.length > 2) {
      this.searchGifs(query);
    } else if (query.length === 0) {
      this.loadGifsByCategory('trending');
    }
  }

  async searchGifs(query) {
    try {
      const response = await fetch(
        `${this.baseUrl}/search?key=${this.apiKey}&q=${encodeURIComponent(query)}&limit=20&media_filter=gif`
      );
      
      if (!response.ok) throw new Error('Failed to search GIFs');
      
      const data = await response.json();
      this.displayGifs(data.results);
      
    } catch (error) {
      console.error('GIF search error:', error);
      this.showGifError('Failed to search GIFs');
    }
  }

  async loadGifsByCategory(category) {
    try {
      let url;
      if (category === 'trending') {
        url = `${this.baseUrl}/trending?key=${this.apiKey}&limit=20&media_filter=gif`;
      } else {
        url = `${this.baseUrl}/search?key=${this.apiKey}&q=${category}&limit=20&media_filter=gif`;
      }
      
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to load GIFs');
      
      const data = await response.json();
      this.displayGifs(data.results);
      
    } catch (error) {
      console.error('GIF loading error:', error);
      this.showGifError('Failed to load GIFs');
    }
  }

  displayGifs(gifs) {
    const grid = document.getElementById('gif-grid');
    if (!grid) return;
    
    grid.innerHTML = '';
    
    if (gifs.length === 0) {
      grid.innerHTML = '<div class="no-gifs">No GIFs found</div>';
      return;
    }
    
    gifs.forEach(gif => {
      const gifElement = document.createElement('div');
      gifElement.className = 'gif-item';
      gifElement.innerHTML = `
        <img src="${gif.media_formats.tinygif.url}" 
             alt="${gif.content_description}"
             data-gif-url="${gif.media_formats.gif.url}"
             data-gif-title="${gif.content_description}">
      `;
      
      gifElement.addEventListener('click', () => {
        this.sendGif(gif.media_formats.gif.url, gif.content_description);
      });
      
      grid.appendChild(gifElement);
    });
  }

  async sendGif(gifUrl, title) {
    try {
      const message = {
        userId: this.currentUserId,
        username: app.currentUser.username,
        text: `🎬 ${title}`,
        media: {
          type: 'gif',
          url: gifUrl,
          title: title
        },
        readBy: {
          [this.currentUserId]: firebase.firestore.FieldValue.serverTimestamp()
        }
      };
      
      await firebaseHelper.sendMessage(this.currentRoom, message);
      this.closeGifPicker();
      
    } catch (error) {
      console.error('Failed to send GIF:', error);
      this.showGifError('Failed to send GIF');
    }
  }

  showGifError(message) {
    const grid = document.getElementById('gif-grid');
    if (grid) {
      grid.innerHTML = `
        <div class="gif-error">
          <i class="fas fa-exclamation-triangle"></i>
          <span>${message}</span>
        </div>
      `;
    }
  }

  cleanup() {
    this.closeGifPicker();
    this.currentRoom = null;
    this.currentUserId = null;
  }
}

// Initialize Tenor handler
const tenorHandler = new TenorHandler();
window.tenorHandler = tenorHandler;