import { StorageService } from "./storageService.js";

/**
 * Handles DOM manipulation and UI states, including simple audio generation for feedback.
 */
export class UiService {
  constructor() {
    this.screens = {
      menu: document.getElementById('menu-screen'),
      loading: document.getElementById('loading-screen'),
      game: document.getElementById('game-screen'),
      end: document.getElementById('end-screen')
    };

    this.audioCtx = null;
  }

  initTheme() {
    const savedTheme = StorageService.getTheme();
    document.documentElement.setAttribute('data-theme', savedTheme);
    document.getElementById('theme-switch').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      StorageService.saveTheme(next);
    });
  }

  showScreen(screenName) {
    Object.values(this.screens).forEach(screen => {
      screen.classList.remove('active');
      screen.classList.add('hidden');
    });

    this.screens[screenName].classList.remove('hidden');

    // Small delay to trigger CSS transition smoothly
    setTimeout(() => this.screens[screenName].classList.add('active'), 50);
  }

  updateMenu(hasSavedGame) {
    const resumeBtn = document.getElementById('btn-resume');
    if (hasSavedGame) {
      resumeBtn.classList.remove('hidden');
    } else {
      resumeBtn.classList.add('hidden');
    }
  }

  setLoading(message) {
    document.getElementById('loading-text').textContent = message;
    this.showScreen('loading');
  }

  renderGame(state, totalRooms) {
    document.getElementById('ui-room-number').textContent = `${state.currentRoom} / ${totalRooms}`;

    const progressPercent = ((state.currentRoom - 1) / totalRooms) * 100;
    document.getElementById('ui-progress-fill').style.width = `${progressPercent}%`;

    document.getElementById('ui-mistakes').textContent = state.mistakes;
    this.updateTimeElapsed(state.timeElapsed);

    const img = document.getElementById('puzzle-image');
    const loader = document.getElementById('image-loader');

    // Reset image and show loader
    if (state.puzzleData) {
      img.classList.add('hidden');
      loader.style.display = 'flex';

      img.onload = () => {
        loader.style.display = 'none';
        img.classList.remove('hidden');
      };
      img.src = state.puzzleData.question;
    }

    const input = document.getElementById('answer-input');
    input.value = '';
    input.focus();
  }

  updateTimeElapsed(seconds) {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    document.getElementById('ui-time').textContent = `${mins}:${secs}`;
  }

  showFeedback(message, type) {
    const feedback = document.getElementById('feedback-message');
    feedback.textContent = message;

    // Use type class for styling (success or error)
    feedback.className = `feedback ${type}`;
    feedback.classList.remove('hidden');

    if (type === 'error') {
      const form = document.getElementById('answer-form');
      form.classList.add('shake');
      setTimeout(() => form.classList.remove('shake'), 500);
      this.playSound('error');
    } else if (type === 'success') {
      this.playSound('success');
    }

    setTimeout(() => {
      feedback.classList.add('hidden');
      feedback.className = 'feedback hidden'; // reset
    }, 3000);
  }

  renderEndScreen(state) {
    const isWin = state.status === 'completed';
    document.getElementById('end-title').textContent = isWin ? 'You Escaped!' : 'Game Over';
    document.getElementById('end-rooms').textContent = Math.min(state.currentRoom - 1, 5) || 5;
    document.getElementById('end-mistakes').textContent = state.mistakes;
    this.updateTimeText(document.getElementById('end-time'), state.timeElapsed);
    document.getElementById('end-score').textContent = state.score || 0;

    document.getElementById('end-stats').style.display = 'flex';
    this.renderLeaderboard();
    this.showScreen('end');
  }

  showLeaderboardOnly() {
    this.renderLeaderboard();
    this.showScreen('end');
    document.getElementById('end-title').textContent = 'Top Escapers';
    document.getElementById('end-stats').style.display = 'none';
  }

  updateTimeText(element, seconds) {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    element.textContent = `${mins}:${secs}`;
  }

  renderLeaderboard() {
    const list = document.getElementById('leaderboard-list');
    list.innerHTML = '';
    const board = StorageService.getLeaderboard();

    if (board.length === 0) {
      list.innerHTML = '<li>No scores yet. Complete a game to set a record!</li>';
      return;
    }

    board.forEach((entry, idx) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>#${idx + 1} - ${entry.date}</span> <strong>${entry.score} pts</strong>`;
      list.appendChild(li);
    });
  }

  // Modern Web Audio API synthesis for seamless cross-browser sound playback
  // avoiding the need to rely on static audio files
  initAudio() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
  }

  playSound(type) {
    this.initAudio();
    if (!this.audioCtx || this.audioCtx.state === 'suspended') {
      return;
    }

    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);

    const now = this.audioCtx.currentTime;

    if (type === 'success') {
      // Bright chime
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, now);
      osc.frequency.exponentialRampToValueAtTime(1200, now + 0.15);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'error') {
      // Low buzz
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(100, now + 0.2);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }
}
