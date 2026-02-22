export class StorageService {
  static STATE_KEY = 'escape_adventure_state';

  static saveState(state) {
    try {
      localStorage.setItem(this.STATE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Local Storage error', e);
    }
  }

  static loadState() {
    try {
      const data = localStorage.getItem(this.STATE_KEY);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      return null;
    }
  }

  static clearState() {
    localStorage.removeItem(this.STATE_KEY);
  }
}
