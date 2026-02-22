export class UiManager {
  constructor() {
    this.screens = document.querySelectorAll('.screen');
    this.overlay = document.getElementById('puzzle-overlay');

    // Puzzle nodes
    this.puzzleImg = document.getElementById('puzzle-img');
    this.puzzleForm = document.getElementById('puzzle-form');
    this.puzzleInput = document.getElementById('puzzle-answer');
    this.errorText = document.getElementById('puzzle-error');
    this.spinnerBox = document.getElementById('loading-spinner');
    this.btnRetryApi = document.getElementById('btn-retry-api');
  }

  showScreen(id) {
    this.screens.forEach(s => s.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
  }

  updateMenu(hasSaved, level) {
    const resumeBtn = document.getElementById('btn-resume');
    const startBtn = document.getElementById('btn-start');
    if (hasSaved) {
      resumeBtn.classList.remove('hidden');
      document.getElementById('resume-lvl').textContent = String(level);
      startBtn.textContent = 'New Game';
    } else {
      resumeBtn.classList.add('hidden');
      startBtn.textContent = 'Play Game';
    }
  }

  showPuzzleLoading() {
    this.overlay.classList.remove('hidden');
    this.spinnerBox.classList.remove('hidden');
    this.puzzleImg.classList.add('hidden');
    this.puzzleForm.classList.add('hidden');
    this.errorText.classList.add('hidden');
    this.btnRetryApi.classList.add('hidden');
  }

  setPuzzleImage(url) {
    this.spinnerBox.classList.add('hidden');
    this.puzzleImg.src = url;

    // Wait for image load
    this.puzzleImg.onload = () => {
      this.puzzleImg.classList.remove('hidden');
      this.puzzleForm.classList.remove('hidden');
      this.puzzleInput.value = '';

      // tiny timeout resolves focus issues on modal open
      setTimeout(() => this.puzzleInput.focus(), 50);
    };
  }

  showPuzzleError(msg, isNetwork = false) {
    this.errorText.textContent = msg;
    this.errorText.classList.remove('hidden');

    if (isNetwork) {
      this.spinnerBox.classList.add('hidden');
      this.puzzleForm.classList.add('hidden');
      this.btnRetryApi.classList.remove('hidden');
    } else {
      // Shake visual feedback
      this.puzzleForm.classList.remove('hidden');
      this.puzzleForm.classList.add('shake');
      setTimeout(() => this.puzzleForm.classList.remove('shake'), 500);
      this.puzzleInput.value = '';
      this.puzzleInput.focus();
    }
  }

  hidePuzzle() {
    this.overlay.classList.add('hidden');
  }

  updateHUD(level, coins, maxCoins, score) {
    document.getElementById('hud-level').textContent = level;
    document.getElementById('hud-coins').textContent = `${coins} / ${maxCoins}`;
    document.getElementById('hud-score').textContent = score;
  }

  showEndScreen(name, score) {
    document.getElementById('end-name').textContent = name;
    document.getElementById('end-score').textContent = score;
    this.showScreen('end-screen');
  }
}
