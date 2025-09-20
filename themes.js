// Theme Management System
class ThemeManager {
  constructor() {
    this.themes = {
      matrix: {
        name: 'Matrix',
        description: 'Green-on-black hacker aesthetic',
        variables: {
          '--bg-primary': '#000000',
          '--bg-secondary': '#001100',
          '--bg-tertiary': '#002200',
          '--text-primary': '#00ff41',
          '--text-secondary': '#00cc33',
          '--text-muted': '#008822',
          '--accent-color': '#00ff41',
          '--error-color': '#ff4444',
          '--success-color': '#00ff41',
          '--warning-color': '#ffaa00',
          '--border-color': '#003300',
          '--user-1': '#00ff41',
          '--user-2': '#ffff00',
          '--user-3': '#ff6600'
        }
      },
      light: {
        name: 'Light Mode',
        description: 'Clean and bright interface',
        variables: {
          '--bg-primary': '#ffffff',
          '--bg-secondary': '#f8f9fa',
          '--bg-tertiary': '#e9ecef',
          '--text-primary': '#212529',
          '--text-secondary': '#495057',
          '--text-muted': '#6c757d',
          '--accent-color': '#007bff',
          '--error-color': '#dc3545',
          '--success-color': '#28a745',
          '--warning-color': '#ffc107',
          '--border-color': '#dee2e6',
          '--user-1': '#007bff',
          '--user-2': '#28a745',
          '--user-3': '#dc3545'
        }
      },
      amoled: {
        name: 'AMOLED Black',
        description: 'Pure black for OLED screens',
        variables: {
          '--bg-primary': '#000000',
          '--bg-secondary': '#111111',
          '--bg-tertiary': '#222222',
          '--text-primary': '#ffffff',
          '--text-secondary': '#cccccc',
          '--text-muted': '#888888',
          '--accent-color': '#bb86fc',
          '--error-color': '#cf6679',
          '--success-color': '#03dac6',
          '--warning-color': '#ffb74d',
          '--border-color': '#333333',
          '--user-1': '#bb86fc',
          '--user-2': '#03dac6',
          '--user-3': '#cf6679'
        }
      },
      'blue-dark': {
        name: 'Blue Dark',
        description: 'Professional dark blue theme',
        variables: {
          '--bg-primary': '#0d1421',
          '--bg-secondary': '#1e2837',
          '--bg-tertiary': '#2a3441',
          '--text-primary': '#ffffff',
          '--text-secondary': '#b3c1d1',
          '--text-muted': '#8892a0',
          '--accent-color': '#4dabf7',
          '--error-color': '#f06292',
          '--success-color': '#66bb6a',
          '--warning-color': '#ffb74d',
          '--border-color': '#3a4651',
          '--user-1': '#4dabf7',
          '--user-2': '#66bb6a',
          '--user-3': '#f06292'
        }
      }
    };
    
    this.currentTheme = 'matrix';
    this.init();
  }

  init() {
    // Load saved theme
    const savedTheme = localStorage.getItem('pakoda-theme');
    if (savedTheme && this.themes[savedTheme]) {
      this.setTheme(savedTheme);
    }
  }

  setTheme(themeName) {
    if (!this.themes[themeName]) {
      console.warn(`Theme "${themeName}" not found`);
      return;
    }

    this.currentTheme = themeName;
    
    // Apply CSS variables
    const theme = this.themes[themeName];
    const root = document.documentElement;
    
    Object.entries(theme.variables).forEach(([property, value]) => {
      root.style.setProperty(property, value);
    });
    
    // Update body class
    document.body.className = `${themeName}-theme`;
    
    // Save to localStorage
    localStorage.setItem('pakoda-theme', themeName);
    
    // Trigger custom event
    document.dispatchEvent(new CustomEvent('themeChanged', {
      detail: { theme: themeName, themeData: theme }
    }));
  }

  getTheme(themeName = this.currentTheme) {
    return this.themes[themeName];
  }

  getCurrentTheme() {
    return this.currentTheme;
  }

  getAllThemes() {
    return this.themes;
  }

  // Dynamic theme creation
  createCustomTheme(name, variables, description = '') {
    this.themes[name] = {
      name: name.charAt(0).toUpperCase() + name.slice(1),
      description: description,
      variables: variables
    };
  }

  // Theme utilities
  isDarkTheme(themeName = this.currentTheme) {
    const theme = this.themes[themeName];
    if (!theme) return false;
    
    // Check if background is dark
    const bgColor = theme.variables['--bg-primary'];
    return this.isColorDark(bgColor);
  }

  isColorDark(color) {
    // Simple check for dark colors
    return color === '#000000' || color.startsWith('#0') || color.startsWith('#1') || color.startsWith('#2');
  }

  // Get contrasting color
  getContrastColor(backgroundColor) {
    return this.isColorDark(backgroundColor) ? '#ffffff' : '#000000';
  }

  // Theme animation effects
  animateThemeTransition(duration = 300) {
    document.body.style.transition = `all ${duration}ms ease`;
    setTimeout(() => {
      document.body.style.transition = '';
    }, duration);
  }

  // Auto theme based on time
  setAutoTheme() {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 18) {
      this.setTheme('light');
    } else {
      this.setTheme(this.currentTheme === 'light' ? 'matrix' : this.currentTheme);
    }
  }

  // System theme detection
  detectSystemTheme() {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return this.currentTheme === 'light' ? 'matrix' : this.currentTheme;
    }
    return 'light';
  }

  // Export theme settings
  exportTheme(themeName = this.currentTheme) {
    const theme = this.themes[themeName];
    if (!theme) return null;
    
    return JSON.stringify(theme, null, 2);
  }

  // Import theme settings
  importTheme(themeJson, name) {
    try {
      const theme = JSON.parse(themeJson);
      if (theme.variables) {
        this.themes[name] = theme;
        return true;
      }
    } catch (error) {
      console.error('Failed to import theme:', error);
    }
    return false;
  }
}

// Initialize theme manager
const themeManager = new ThemeManager();

// Make it globally available
window.themeManager = themeManager;