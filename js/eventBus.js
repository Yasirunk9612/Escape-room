export class EventBus {
  constructor() {
    this.listeners = {};
  }

  on(name, fn) {
    (this.listeners[name] = this.listeners[name] || []).push(fn);
  }

  off(name, fn) {
    if (!this.listeners[name]) return;
    this.listeners[name] = this.listeners[name].filter(f => f !== fn);
  }

  emit(name, data) {
    (this.listeners[name] || []).slice().forEach(fn => {
      try { fn(data); } catch (e) { console.error(e); }
    });

    try {
      window.dispatchEvent(new CustomEvent(name, { detail: data }));
    } catch (e) { }
  }
}
