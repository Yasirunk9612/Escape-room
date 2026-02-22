import { ApiService } from './apiService.js';
import { StorageService } from './storageService.js';
import { UiManager } from './uiManager.js';
import { LevelManager } from './levelManager.js';
import { GameEngine } from './gameEngine.js';

const API_URL = 'https://marcconrad.com/uob/heart/api.php?out=json';

class GameApp {
  constructor() {
    this.api = new ApiService(API_URL);
    this.ui = new UiManager();
    this.engine = null; // Instantiated per level

    this.state = {
      username: '',
      level: 1,
      score: 0,
      globalCoins: 0,
      currentPuzzle: null
    };

    this.totalLevels = 3; // Cap set based on LevelManager.js arrays

    this.initDOM();
  }

  initDOM() {
    // Hydrate from storage to populate menu fields
    const saved = StorageService.loadState();
    if (saved) {
      const { username, level, score, globalCoins } = saved;
      if (username && level <= this.totalLevels) {
        this.state.username = username;
        this.state.level = level;
        this.state.score = score;
        this.state.globalCoins = globalCoins;
        document.getElementById('player-name').value = username;
        this.ui.updateMenu(true, level);
      } else {
        this.ui.updateMenu(false);
      }
    }

    // Bind Main Menu Buttons
    document.getElementById('btn-start').addEventListener('click', () => {
      const name = document.getElementById('player-name').value.trim();
      if (!name) {
        alert('Please enter a name to play!');
        return;
      }
      this.state.username = name;

      // Clean slate new game overwrite
      this.state.level = 1;
      this.state.score = 0;
      this.state.globalCoins = 0;
      StorageService.saveState(this.state);
      this.startLevel();
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      if (this.state.level <= this.totalLevels) {
        this.startLevel();
      } else {
        this.ui.showScreen('end-screen');
      }
    });

    document.getElementById('btn-manual').addEventListener('click', () => {
      this.ui.showScreen('manual-screen');
    });

    document.getElementById('btn-manual-back').addEventListener('click', () => {
      this.ui.showScreen('menu-screen');
    });

    // Playtime Controls
    document.getElementById('btn-quit').addEventListener('click', () => {
      this.destroyEngine();
      this.ui.showScreen('menu-screen');
      this.ui.updateMenu(true, this.state.level); // updates screen text
    });

    // Puzzle Controls
    document.getElementById('puzzle-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.evaluatePuzzle();
    });

    document.getElementById('btn-retry-api').addEventListener('click', () => {
      this.triggerDoorAPI();
    });

    // End View Output
    document.getElementById('btn-menu-end').addEventListener('click', () => {
      this.ui.showScreen('menu-screen');
      this.ui.updateMenu(false); // remove resume option since finished
      StorageService.clearState();
    });
  }

  startLevel() {
    this.ui.showScreen('game-screen');
    this.ui.hidePuzzle(); // sanity clear

    const layout = LevelManager.getLevel(this.state.level);
    if (!layout) {
      // Unlikely fallback, handles overflow
      this.handleVictory();
      return;
    }

    const maxCoins = layout.coins.length;

    // Initial HUD reset
    this.ui.updateHUD(this.state.level, 0, maxCoins, this.state.score);

    // Start 2D Canvas System
    const canvas = document.getElementById('game-canvas');
    this.destroyEngine(); // clear prev

    this.engine = new GameEngine(canvas, layout, {
      onCoinCollected: (current, max) => {
        const totalScoreStr = this.state.score + (current * 100);
        this.ui.updateHUD(this.state.level, current, max, totalScoreStr);
      },
      onDoorReached: () => {
        this.triggerDoorAPI();
      },
      onDeath: () => {
        // Penalize score for dropping into void
        this.state.score = Math.max(0, this.state.score - 50);
        this.ui.updateHUD(this.state.level, this.engine.state.coinsCollected, maxCoins, this.state.score);
      }
    });

    // Ensures mobile context executes audio start
    if (this.engine.audioCtx && this.engine.audioCtx.state === 'suspended') {
      this.engine.audioCtx.resume();
    }

    this.engine.start();
  }

  destroyEngine() {
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }
  }

  async triggerDoorAPI() {
    this.ui.showPuzzleLoading();

    try {
      const data = await this.api.fetchPuzzle();
      this.state.currentPuzzle = data;

      // Re-bind engine playtone for sound from HTML click context
      if (this.engine && this.engine.audioCtx && this.engine.audioCtx.state === 'suspended') {
        this.engine.audioCtx.resume();
      }

      this.ui.setPuzzleImage(data.question);

    } catch (e) {
      this.ui.showPuzzleError("Failed to connect to lock API server.", true);
    }
  }

  evaluatePuzzle() {
    const inputBox = document.getElementById('puzzle-answer');
    const userAnswer = inputBox.value.trim();

    if (userAnswer === String(this.state.currentPuzzle.solution)) {
      // Success
      this.ui.hidePuzzle();
      this.advanceLevel();
    } else {
      // Fail
      this.state.score = Math.max(0, this.state.score - 200); // 200 point penalty for guessing wrong
      const totalMax = LevelManager.getLevel(this.state.level).coins.length;
      this.ui.updateHUD(this.state.level, totalMax, totalMax, this.state.score);

      this.ui.showPuzzleError("Access Denied! Incorrect formula.");
      this.engine.playSound('death'); // reuse death buzzer for error
    }
  }

  advanceLevel() {
    this.destroyEngine();

    // Finalize score math
    const finalCoins = LevelManager.getLevel(this.state.level).coins.length;
    this.state.globalCoins += finalCoins;
    this.state.score += (finalCoins * 100) + 1000; // Complete bonuses

    this.state.level++;

    StorageService.saveState(this.state);

    if (this.state.level > this.totalLevels) {
      this.handleVictory();
    } else {
      this.startLevel();
    }
  }

  handleVictory() {
    this.ui.showEndScreen(this.state.username, this.state.score);
    StorageService.clearState();
  }
}

// Bootstrap
document.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
