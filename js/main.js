import { ApiService } from './apiService.js';
import { StorageService } from './storageService.js';
import { UiManager } from './uiManager.js';
import { LevelManager } from './levelManager.js';
import { GameEngine } from './gameEngine.js';
import { EventBus } from './eventBus.js';
import { VirtualIdentity } from './virtualIdentity.js';

const API_URL = 'https://marcconrad.com/uob/heart/api.php?out=json';

class GameApp {
  constructor() {
    this.api = new ApiService(API_URL);
    this.ui = new UiManager();
    window.eventBus = new EventBus();
    window.virtualIdentity = new VirtualIdentity();
    window.uiManager = this.ui;
    window.storageService = StorageService;
    window.gameApp = this;
    this.engine = null;
    this.deathTimer = null;
    this.deathCountdownInterval = null;
    this.deathRestartTimeout = null;

    this.state = {
      username: '',
      level: 1,
      score: 0,
      globalCoins: 0,
      currentPuzzle: null,
      currentLevelName: ''
    };

    this.totalLevels = 5;

    this.initDOM();
  }

  cleanupLevelSession() {
    this.clearDeathTimer();
    this.state.currentPuzzle = null;
    this.ui.hidePuzzle();
    this.ui.hideLostState();
    this.destroyEngine();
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
      this.state.currentLevelName = '';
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
    document.getElementById('btn-restart').addEventListener('click', () => {
      this.restartLevel();
    });

    document.getElementById('btn-quit').addEventListener('click', () => {
      this.quitToMenu();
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
      this.restartGame();
    });
  }

  applyScenarioTheme(theme) {
    document.body.dataset.scenario = theme || 'neutral';
  }

  clearScenarioTheme() {
    document.body.dataset.scenario = 'neutral';
  }

  startLevel() {
    this.clearDeathTimer();
    this.ui.hideLostState();
    this.ui.showScreen('game-screen');
    this.ui.hidePuzzle(); // sanity clear

    const layout = LevelManager.getLevel(this.state.level);
    if (!layout) {
      // Unlikely fallback, handles overflow
      this.handleVictory();
      return;
    }

    const maxCoins = layout.coins.length;
    this.state.currentLevelName = layout.name || '';
    this.levelStartedAt = performance.now();
    this.applyScenarioTheme(layout.theme);

    // Initial HUD reset
    this.ui.updateHUD(this.state.level, 0, maxCoins, this.state.score, this.state.currentLevelName, this.state.username);

    // Start 2D Canvas System
    const canvas = document.getElementById('game-canvas');
    this.destroyEngine(); // clear prev

    this.engine = new GameEngine(canvas, layout, {
      onCoinCollected: (current, max) => {
        const totalScoreStr = this.state.score + (current * this.getCoinValue(this.state.level));
        this.ui.updateHUD(this.state.level, current, max, totalScoreStr, this.state.currentLevelName, this.state.username);
      },
      onDoorReached: () => {
        this.triggerDoorAPI();
      },
      onDeath: () => {
        this.restartLevel();
      }
    });

    window.engine = this.engine;

    // Ensures mobile context executes audio start
    try {
      if (this.engine && this.engine.audioAvailable && this.engine.audioCtx && this.engine.audioCtx.state === 'suspended') {
        // resume may return a promise in some browsers
        const p = this.engine.audioCtx.resume();
        if (p && typeof p.then === 'function') p.catch(err => console.warn('[GameApp] audio resume failed:', err && err.message ? err.message : err));
      }
    } catch (e) {
      console.warn('[GameApp] audio resume threw:', e && e.message ? e.message : e);
    }

    StorageService.saveState(this.state);
    this.engine.start();
  }

  destroyEngine() {
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }

    window.engine = null;
  }

  clearDeathTimer() {
    if (this.deathTimer) {
      clearTimeout(this.deathTimer);
      this.deathTimer = null;
    }

    if (this.deathCountdownInterval) {
      clearInterval(this.deathCountdownInterval);
      this.deathCountdownInterval = null;
    }

    if (this.deathRestartTimeout) {
      clearTimeout(this.deathRestartTimeout);
      this.deathRestartTimeout = null;
    }
  }

  quitToMenu() {
    this.cleanupLevelSession();
    StorageService.saveState(this.state);
    this.clearScenarioTheme();
    this.ui.showScreen('menu-screen');
    this.ui.updateMenu(Boolean(this.state.username), this.state.level);
  }

  restartGame() {
    this.cleanupLevelSession();
    this.clearScenarioTheme();

    this.state.level = 1;
    this.state.score = 0;
    this.state.globalCoins = 0;
    this.state.currentPuzzle = null;
    this.state.currentLevelName = '';

    StorageService.saveState(this.state);
    this.startLevel();
  }

  getCoinValue(levelNumber) {
    return 100 + ((levelNumber - 1) * 25);
  }

  getClearBonus(levelNumber) {
    return 300 + (levelNumber * 150);
  }

  getDeathPenalty(levelNumber) {
    return 75 + (levelNumber * 25);
  }

  getWrongAnswerPenalty(levelNumber) {
    return 100 + (levelNumber * 50);
  }

  getTimeBonus() {
    if (!this.levelStartedAt) return 0;
    const elapsedSeconds = Math.floor((performance.now() - this.levelStartedAt) / 1000);
    return Math.max(0, 300 - (elapsedSeconds * 3));
  }

  restartLevel() {
    this.cleanupLevelSession();
    StorageService.saveState(this.state);
    window.setTimeout(() => {
      this.startLevel();
    }, 0);
  }

  async triggerDoorAPI() {
    this.ui.showPuzzleLoading();

    try {
      const data = await this.api.fetchPuzzle();
      this.state.currentPuzzle = data;

      try {
        if (this.engine && this.engine.audioAvailable && this.engine.audioCtx && this.engine.audioCtx.state === 'suspended') {
          const p2 = this.engine.audioCtx.resume();
          if (p2 && typeof p2.then === 'function') p2.catch(err => console.warn('[GameApp] audio resume failed:', err && err.message ? err.message : err));
        }
      } catch (e) {
        console.warn('[GameApp] audio resume threw:', e && e.message ? e.message : e);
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
      this.state.score = Math.max(0, this.state.score - this.getWrongAnswerPenalty(this.state.level));
      const totalMax = LevelManager.getLevel(this.state.level).coins.length;
      this.ui.updateHUD(this.state.level, totalMax, totalMax, this.state.score, this.state.currentLevelName, this.state.username);

      this.ui.showPuzzleError("Access Denied! Incorrect formula.");
      this.engine.playSound('death'); // reuse death buzzer for error
      StorageService.saveState(this.state);
    }
  }

  advanceLevel() {
    this.destroyEngine();

    // Finalize score math
    const finalCoins = LevelManager.getLevel(this.state.level).coins.length;
    this.state.globalCoins += finalCoins;
    const coinPoints = finalCoins * this.getCoinValue(this.state.level);
    const completionBonus = this.getClearBonus(this.state.level);
    const timeBonus = this.getTimeBonus();
    this.state.score += coinPoints + completionBonus + timeBonus;

    this.state.level++;
    this.state.currentLevelName = '';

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
