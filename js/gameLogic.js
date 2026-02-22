import { StorageService } from './storageService.js';

/**
 * Core game state and logic class.
 */
export class GameLogic {
  constructor(apiService) {
    this.apiService = apiService;
    this.totalRooms = 5;
    this.resetState();
  }

  resetState() {
    this.state = {
      currentRoom: 1,
      mistakes: 0,
      timeElapsed: 0, // in seconds
      score: 0,
      puzzleData: null,
      status: 'idle' // idle, loading, playing, error, completed
    };
  }

  loadSavedState() {
    const saved = StorageService.loadGameState();
    if (saved && saved.currentRoom <= this.totalRooms && saved.status !== 'completed') {
      this.state = saved;
      return true;
    }
    return false;
  }

  saveState() {
    StorageService.saveGameState(this.state);
  }

  clearState() {
    StorageService.clearGameState();
    this.resetState();
  }

  async fetchNextPuzzle() {
    this.state.status = 'loading';
    // Wait on the api service logic
    try {
      const data = await this.apiService.fetchPuzzle();
      this.state.puzzleData = data;
      this.state.status = 'playing';
      this.saveState();
      return data;
    } catch (error) {
      this.state.status = 'error';
      throw error;
    }
  }

  checkAnswer(answer) {
    const isCorrect = String(answer).trim() === String(this.state.puzzleData.solution);

    if (isCorrect) {
      this.state.currentRoom++;
      if (this.state.currentRoom > this.totalRooms) {
        this.state.status = 'completed';
        this.calculateScore();
      }
      this.saveState();
    } else {
      this.state.mistakes++;
      this.saveState();
    }

    return isCorrect;
  }

  incrementTime() {
    if (this.state.status === 'playing') {
      this.state.timeElapsed++;
      this.saveState();
    }
  }

  calculateScore() {
    const baseScore = 10000;
    const mistakePenalty = this.state.mistakes * 500;
    const timePenalty = this.state.timeElapsed * 10;
    this.state.score = Math.max(0, baseScore - mistakePenalty - timePenalty);
    return this.state.score;
  }
}
