export class VirtualIdentity {
  constructor() {
    this.cache = {};
  }

  generate(prefix = 'VID') {
    const id = prefix + '-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    this.cache[id] = { created: Date.now() };
    return id;
  }

  getAny() {
    return Object.keys(this.cache)[0] || null;
  }
}
