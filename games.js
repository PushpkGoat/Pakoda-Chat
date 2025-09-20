// Games System
class GamesHandler {
  constructor() {
    this.currentRoom = null;
    this.currentUserId = null;
    this.currentGame = null;
    this.gameState = null;
    
    // Drawing game properties
    this.canvas = null;
    this.ctx = null;
    this.isDrawing = false;
    this.currentColor = '#000000';
    this.currentTool = 'pen';
    this.lastX = 0;
    this.lastY = 0;
    
    this.init();
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Game buttons
    document.getElementById('tictactoe-btn').addEventListener('click', () => {
      this.startGame('tictactoe');
    });
    
    document.getElementById('drawing-btn').addEventListener('click', () => {
      this.startGame('drawing');
    });
  }

  initialize(roomId, userId) {
    this.currentRoom = roomId;
    this.currentUserId = userId;
  }

  async startGame(gameType) {
    this.currentGame = gameType;
    const gameArea = document.getElementById('game-area');
    
    switch (gameType) {
      case 'tictactoe':
        this.setupTicTacToe(gameArea);
        break;
      case 'drawing':
        this.setupDrawingGame(gameArea);
        break;
    }
    
    // Listen to game state changes
    firebaseHelper.listenToGameState(gameType, this.handleGameStateChange.bind(this));
  }

  // Tic Tac Toe Game
  setupTicTacToe(container) {
    container.innerHTML = `
      <div class="game-header">
        <h3>Tic Tac Toe</h3>
        <div class="game-status" id="tictactoe-status">Waiting for players...</div>
      </div>
      <div class="tictactoe-board" id="tictactoe-board"></div>
      <div class="game-actions">
        <button id="tictactoe-reset" class="game-btn">New Game</button>
      </div>
    `;
    
    this.createTicTacToeBoard();
    
    // Initialize game state
    this.initializeTicTacToe();
    
    document.getElementById('tictactoe-reset').addEventListener('click', this.resetTicTacToe.bind(this));
  }

  createTicTacToeBoard() {
    const board = document.getElementById('tictactoe-board');
    board.innerHTML = '';
    
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('button');
      cell.className = 'tictactoe-cell';
      cell.dataset.index = i;
      cell.addEventListener('click', () => this.handleTicTacToeMove(i));
      board.appendChild(cell);
    }
  }

  async initializeTicTacToe() {
    const initialState = {
      board: Array(9).fill(''),
      currentPlayer: 'X',
      players: {},
      winner: null,
      gameOver: false
    };
    
    await firebaseHelper.updateGameState(this.currentRoom, 'tictactoe', initialState);
  }

  async handleTicTacToeMove(index) {
    if (!this.gameState || this.gameState.gameOver) return;
    
    const { board, currentPlayer, players } = this.gameState;
    
    // Check if cell is empty and it's player's turn
    if (board[index] !== '' || !this.isPlayerTurn(currentPlayer)) return;
    
    // Make move
    const newBoard = [...board];
    newBoard[index] = currentPlayer;
    
    // Check for winner
    const winner = this.checkTicTacToeWinner(newBoard);
    const gameOver = winner !== null || newBoard.every(cell => cell !== '');
    
    const newState = {
      ...this.gameState,
      board: newBoard,
      currentPlayer: currentPlayer === 'X' ? 'O' : 'X',
      winner: winner,
      gameOver: gameOver
    };
    
    // Add player to the game if not already added
    if (!players[this.currentUserId]) {
      const availableSymbol = Object.values(players).includes('X') ? 'O' : 'X';
      newState.players[this.currentUserId] = availableSymbol;
    }
    
    await firebaseHelper.updateGameState(this.currentRoom, 'tictactoe', newState);
  }

  isPlayerTurn(currentPlayer) {
    return this.gameState.players[this.currentUserId] === currentPlayer;
  }

  checkTicTacToeWinner(board) {
    const winPatterns = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
      [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
      [0, 4, 8], [2, 4, 6] // Diagonals
    ];
    
    for (let pattern of winPatterns) {
      const [a, b, c] = pattern;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    
    return null;
  }

  async resetTicTacToe() {
    await this.initializeTicTacToe();
  }

  updateTicTacToeUI(gameState) {
    this.gameState = gameState;
    
    // Update board
    const cells = document.querySelectorAll('.tictactoe-cell');
    cells.forEach((cell, index) => {
      const cellValue = gameState.board[index] || '';
      cell.textContent = cellValue;
      cell.className = `tictactoe-cell ${cellValue.toLowerCase()}`;
    });
    
    // Update status
    const statusElement = document.getElementById('tictactoe-status');
    if (gameState.winner) {
      statusElement.textContent = `Player ${gameState.winner} wins!`;
    } else if (gameState.gameOver) {
      statusElement.textContent = 'Game Over - Draw!';
    } else {
      const isMyTurn = this.isPlayerTurn(gameState.currentPlayer);
      statusElement.textContent = isMyTurn ? 'Your turn!' : `Player ${gameState.currentPlayer}'s turn`;
    }
  }

  // Drawing Game
  setupDrawingGame(container) {
    container.innerHTML = `
      <div class="game-header">
        <h3>Draw & Guess</h3>
        <div class="game-status" id="drawing-status">Start drawing!</div>
      </div>
      <div class="drawing-controls">
        <div class="drawing-tools">
          <button class="tool-btn active" data-tool="pen">
            <i class="fas fa-pen"></i>
          </button>
          <button class="tool-btn" data-tool="eraser">
            <i class="fas fa-eraser"></i>
          </button>
          <button class="tool-btn" data-tool="clear">
            <i class="fas fa-trash"></i>
          </button>
        </div>
        <div class="color-palette">
          <button class="color-btn active" data-color="#000000" style="background: #000000"></button>
          <button class="color-btn" data-color="#ff0000" style="background: #ff0000"></button>
          <button class="color-btn" data-color="#00ff00" style="background: #00ff00"></button>
          <button class="color-btn" data-color="#0000ff" style="background: #0000ff"></button>
          <button class="color-btn" data-color="#ffff00" style="background: #ffff00"></button>
          <button class="color-btn" data-color="#ff00ff" style="background: #ff00ff"></button>
          <button class="color-btn" data-color="#00ffff" style="background: #00ffff"></button>
        </div>
      </div>
      <canvas id="drawing-canvas" class="drawing-canvas" width="500" height="400"></canvas>
      <div class="drawing-actions">
        <button id="drawing-save" class="game-btn">Save Drawing</button>
        <button id="drawing-clear" class="game-btn">Clear All</button>
      </div>
    `;
    
    this.setupDrawingCanvas();
    this.setupDrawingControls();
  }

  setupDrawingCanvas() {
    this.canvas = document.getElementById('drawing-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    // Set canvas size responsive
    this.resizeCanvas();
    window.addEventListener('resize', this.resizeCanvas.bind(this));
    
    // Drawing event listeners
    this.canvas.addEventListener('mousedown', this.startDrawing.bind(this));
    this.canvas.addEventListener('mousemove', this.draw.bind(this));
    this.canvas.addEventListener('mouseup', this.stopDrawing.bind(this));
    this.canvas.addEventListener('mouseout', this.stopDrawing.bind(this));
    
    // Touch events for mobile
    this.canvas.addEventListener('touchstart', this.handleTouch.bind(this));
    this.canvas.addEventListener('touchmove', this.handleTouch.bind(this));
    this.canvas.addEventListener('touchend', this.stopDrawing.bind(this));
  }

  setupDrawingControls() {
    // Tool buttons
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        e.target.closest('.tool-btn').classList.add('active');
        
        const tool = e.target.closest('.tool-btn').dataset.tool;
        this.currentTool = tool;
        
        if (tool === 'clear') {
          this.clearCanvas();
        }
      });
    });
    
    // Color buttons
    document.querySelectorAll('.color-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        this.currentColor = e.target.dataset.color;
      });
    });
    
    // Action buttons
    document.getElementById('drawing-save').addEventListener('click', this.saveDrawing.bind(this));
    document.getElementById('drawing-clear').addEventListener('click', this.clearCanvas.bind(this));
  }

  resizeCanvas() {
    const container = this.canvas.parentElement;
    const maxWidth = container.clientWidth - 40; // Account for padding
    const aspectRatio = 500 / 400;
    
    if (maxWidth < 500) {
      this.canvas.style.width = maxWidth + 'px';
      this.canvas.style.height = (maxWidth / aspectRatio) + 'px';
    } else {
      this.canvas.style.width = '500px';
      this.canvas.style.height = '400px';
    }
  }

  startDrawing(e) {
    this.isDrawing = true;
    [this.lastX, this.lastY] = this.getMousePos(e);
  }

  draw(e) {
    if (!this.isDrawing) return;
    
    const [currentX, currentY] = this.getMousePos(e);
    
    this.ctx.beginPath();
    this.ctx.moveTo(this.lastX, this.lastY);
    this.ctx.lineTo(currentX, currentY);
    
    if (this.currentTool === 'eraser') {
      this.ctx.globalCompositeOperation = 'destination-out';
      this.ctx.lineWidth = 20;
    } else {
      this.ctx.globalCompositeOperation = 'source-over';
      this.ctx.strokeStyle = this.currentColor;
      this.ctx.lineWidth = 3;
    }
    
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.stroke();
    
    [this.lastX, this.lastY] = [currentX, currentY];
    
    // Sync drawing in real-time (throttled)
    this.throttledSyncDrawing();
  }

  stopDrawing() {
    this.isDrawing = false;
  }

  handleTouch(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent(e.type === 'touchstart' ? 'mousedown' : 'mousemove', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    this.canvas.dispatchEvent(mouseEvent);
  }

  getMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    
    return [
      (e.clientX - rect.left) * scaleX,
      (e.clientY - rect.top) * scaleY
    ];
  }

  clearCanvas() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.syncDrawing();
  }

  async saveDrawing() {
    const dataURL = this.canvas.toDataURL('image/png');
    
    // Send as image message
    const message = {
      userId: this.currentUserId,
      username: app.currentUser.username,
      text: '🎨 Shared a drawing',
      media: {
        type: 'image',
        url: dataURL,
        name: 'drawing.png'
      },
      readBy: {
        [this.currentUserId]: firebase.firestore.FieldValue.serverTimestamp()
      }
    };
    
    await firebaseHelper.sendMessage(this.currentRoom, message);
  }

  // Throttled function for real-time drawing sync
  throttledSyncDrawing = this.throttle(() => {
    this.syncDrawing();
  }, 100);

  async syncDrawing() {
    const imageData = this.canvas.toDataURL();
    const gameState = {
      type: 'drawing',
      imageData: imageData,
      timestamp: Date.now()
    };
    
    await firebaseHelper.updateGameState(this.currentRoom, 'drawing', gameState);
  }

  updateDrawingUI(gameState) {
    if (!gameState || !this.canvas) return;
    
    // Don't update if this is our own drawing
    if (Math.abs(Date.now() - gameState.timestamp) < 200) return;
    
    const img = new Image();
    img.onload = () => {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.drawImage(img, 0, 0);
    };
    img.src = gameState.imageData;
  }

  // Game state change handler
  handleGameStateChange(gameState) {
    if (!gameState) return;
    
    switch (this.currentGame) {
      case 'tictactoe':
        this.updateTicTacToeUI(gameState);
        break;
      case 'drawing':
        this.updateDrawingUI(gameState);
        break;
    }
  }

  // Utility function for throttling
  throttle(func, limit) {
    let inThrottle;
    return function() {
      const args = arguments;
      const context = this;
      if (!inThrottle) {
        func.apply(context, args);
        inThrottle = true;
        setTimeout(() => inThrottle = false, limit);
      }
    };
  }

  cleanup() {
    this.currentRoom = null;
    this.currentUserId = null;
    this.currentGame = null;
    this.gameState = null;
    
    if (this.canvas) {
      this.canvas = null;
      this.ctx = null;
    }
  }
}

// Initialize games handler
const gamesHandler = new GamesHandler();
window.gamesHandler = gamesHandler;