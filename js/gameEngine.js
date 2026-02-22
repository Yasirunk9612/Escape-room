import { Player } from './player.js';

export class GameEngine {
  constructor(canvas, levelData, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    // Disable anti-aliasing for sharp pixel look on rects
    this.ctx.imageSmoothingEnabled = false;

    this.level = levelData;
    this.onDoorReached = options.onDoorReached || (() => { });
    this.onCoinCollected = options.onCoinCollected || (() => { });
    this.onDeath = options.onDeath || (() => { });

    this.player = new Player(levelData.start.x, levelData.start.y);
    this.keys = {};

    this.state = {
      coinsCollected: 0,
      totalCoins: levelData.coins.length,
      doorUnlocked: false,
      paused: false
    };

    this.particles = [];
    this.lastTime = 0;
    this.animationId = null;

    this.bindEvents();
    this.initAudio();
  }

  bindEvents() {
    this.keydownFn = (e) => { this.keys[e.key] = true; };
    this.keyupFn = (e) => { this.keys[e.key] = false; };

    window.addEventListener('keydown', this.keydownFn);
    window.addEventListener('keyup', this.keyupFn);

    // Listen for internal sound events emitted by Player
    this.soundFn = (e) => this.playSound(e.detail);
    window.addEventListener('playTone', this.soundFn);
  }

  destroy() {
    window.removeEventListener('keydown', this.keydownFn);
    window.removeEventListener('keyup', this.keyupFn);
    window.removeEventListener('playTone', this.soundFn);

    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
  }

  start() {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  pause() {
    this.state.paused = true;
  }

  resume() {
    this.state.paused = false;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  loop(time) {
    if (!this.state.paused) {
      // physics calculation isn't pure delta-time to keep platforming deterministic,
      // but we track time for animation frames
      this.update();
      this.draw();
    }

    // Loop continuously regardless, but skip physics if paused
    this.animationId = requestAnimationFrame((t) => this.loop(t));
  }

  update() {
    // Evaluate horizontal movement and collisions
    this.player.updateX(this.keys);
    this.checkCollisionsX();

    // Evaluate vertical movement and collisions
    this.player.updateY(this.keys);
    this.checkCollisionsY();

    // Floor death detection (falling off map)
    if (this.player.y > this.canvas.height + 100) {
      this.onDeath();
      // Reset position manually to avoid reload
      this.player.x = this.level.start.x;
      this.player.y = this.level.start.y;
      this.player.vy = 0;
      this.playSound('death');
    }

    // Screen boundaries (left/right bounds limit)
    if (this.player.x < 0) this.player.x = 0;
    if (this.player.x + this.player.width > this.canvas.width) {
      this.player.x = this.canvas.width - this.player.width;
    }

    // Interaction with coins
    this.level.coins.forEach(coin => {
      if (!coin.collected) {
        const coinHitbox = { x: coin.x, y: coin.y, width: 16, height: 16 };
        if (this.checkAABB(this.player.getHitbox(), coinHitbox)) {
          coin.collected = true;
          this.state.coinsCollected++;
          this.spawnParticles(coin.x + 8, coin.y + 8, '#fbbf24', 10);
          this.playSound('coin');
          this.onCoinCollected(this.state.coinsCollected, this.state.totalCoins);

          if (this.state.coinsCollected >= this.state.totalCoins) {
            this.state.doorUnlocked = true;
            this.playSound('unlock');
          }
        }
      }
    });

    // Interaction with Door
    if (this.state.doorUnlocked) {
      const doorBox = { x: this.level.door.x, y: this.level.door.y, width: this.level.door.w, height: this.level.door.h };
      if (this.checkAABB(this.player.getHitbox(), doorBox)) {
        this.pause();
        this.onDoorReached();
      }
    }

    // Update Particle system
    for (let i = this.particles.length - 1; i >= 0; i--) {
      let p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= 0.03;
      if (p.alpha <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  checkCollisionsX() {
    this.level.platforms.forEach(p => {
      const rect = { x: p.x, y: p.y, width: p.w, height: p.h };
      if (this.checkAABB(this.player.getHitbox(), rect)) {

        // If moving right, snap to left edge
        if (this.player.vx > 0) {
          this.player.x = rect.x - this.player.width;
        }
        // If moving left, snap to right edge
        else if (this.player.vx < 0) {
          this.player.x = rect.x + rect.width;
        }

        this.player.vx = 0;
      }
    });
  }

  checkCollisionsY() {
    this.player.grounded = false;

    this.level.platforms.forEach(p => {
      const rect = { x: p.x, y: p.y, width: p.w, height: p.h };
      const playerBox = this.player.getHitbox();

      if (this.checkAABB(playerBox, rect)) {
        // Falling Down -> hit floor
        if (this.player.vy > 0) {
          // Visually snap bottom of player to top of platform
          this.player.y = rect.y - (this.player.height);

          // If crouched, correct the internal mathematical offset so drawing remains aligned
          if (this.player.crouching) {
            this.player.y -= (this.player.normalHeight - this.player.crouchHeight);
          }

          this.player.grounded = true;
        }
        // Jumping Up -> hit ceiling
        else if (this.player.vy < 0) {
          this.player.y = rect.y + rect.height;
        }

        this.player.vy = 0;
      }
    });
  }

  // AABB Collision bounds check Utility
  checkAABB(r1, r2) {
    return r1.x < r2.x + r2.width &&
      r1.x + r1.width > r2.x &&
      r1.y < r2.y + r2.height &&
      r1.y + r1.height > r2.y;
  }

  spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        alpha: 1,
        color: color
      });
    }
  }

  draw() {
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Clear frame
    this.ctx.clearRect(0, 0, w, h);

    // Draw deep backdrop (matching CSS)
    this.ctx.fillStyle = '#0f172a';
    this.ctx.fillRect(0, 0, w, h);

    // Subtly draw a grid
    this.ctx.strokeStyle = 'rgba(255,255,255,0.02)';
    this.ctx.lineWidth = 1;
    for (let ix = 0; ix < w; ix += 50) {
      this.ctx.beginPath(); this.ctx.moveTo(ix, 0); this.ctx.lineTo(ix, h); this.ctx.stroke();
    }
    for (let iy = 0; iy < h; iy += 50) {
      this.ctx.beginPath(); this.ctx.moveTo(0, iy); this.ctx.lineTo(w, iy); this.ctx.stroke();
    }

    // Draw Platforms
    this.level.platforms.forEach(p => {
      // body
      this.ctx.fillStyle = '#1e293b';
      this.ctx.fillRect(p.x, p.y, p.w, p.h);

      // Neon top lip
      this.ctx.fillStyle = '#475569';
      this.ctx.fillRect(p.x, p.y, p.w, 4);

      // outline bounds
      this.ctx.strokeStyle = '#334155';
      this.ctx.strokeRect(p.x, p.y, p.w, p.h);
    });

    // Draw Door
    const d = this.level.door;

    // Door Frame
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(d.x, d.y, d.w, d.h);

    if (this.state.doorUnlocked) {
      // Glowing unlocked interior
      this.ctx.fillStyle = '#10b981'; // success green
      this.ctx.shadowColor = '#10b981';
      this.ctx.shadowBlur = 15;

      const pulse = 10 + Math.sin(performance.now() / 150) * 5;
      this.ctx.shadowBlur = pulse; // Animate glow pulse

    } else {
      // Blocked red interior
      this.ctx.fillStyle = '#991b1b'; // locked red
      this.ctx.shadowBlur = 0;
    }

    this.ctx.fillRect(d.x + 4, d.y + 4, d.w - 8, d.h - 4); // internal pane
    this.ctx.shadowBlur = 0; // reset shadow overflow

    // Draw Coins
    this.level.coins.forEach(coin => {
      if (!coin.collected) {
        // Bobbing animation offset
        const bobY = Math.sin((performance.now() + coin.x) / 200) * 3;

        this.ctx.fillStyle = '#fbbf24';
        this.ctx.beginPath();
        this.ctx.arc(coin.x + 8, coin.y + 8 + bobY, 8, 0, Math.PI * 2);
        this.ctx.fill();

        // coin shine
        this.ctx.fillStyle = '#fef3c7';
        this.ctx.beginPath();
        this.ctx.arc(coin.x + 5, coin.y + 5 + bobY, 3, 0, Math.PI * 2);
        this.ctx.fill();
      }
    });

    // Render Particles
    this.particles.forEach(p => {
      this.ctx.globalAlpha = p.alpha;
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(p.x, p.y, 4, 4);
    });
    this.ctx.globalAlpha = 1.0;

    // Player is drawn last to appear on top
    this.player.draw(this.ctx);
  }

  initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      this.audioCtx = new AudioContext();
    }
  }

  playSound(type) {
    if (!this.audioCtx || this.audioCtx.state === 'suspended') return;

    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    const now = this.audioCtx.currentTime;

    if (type === 'jump') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.1);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'coin') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(1400, now + 0.1);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'unlock') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.linearRampToValueAtTime(600, now + 0.2);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (type === 'death') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(50, now + 0.4);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }
}
