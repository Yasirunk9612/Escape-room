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
    this.movingPlatforms = (levelData.movingPlatforms || []).map(platform => ({
      ...platform,
      startX: platform.x,
      startY: platform.y,
      deltaX: 0,
      deltaY: 0,
      direction: platform.direction || 1
    }));
    this.hazards = (levelData.hazards || []).map(hazard => ({ ...hazard }));

    this.state = {
      coinsCollected: 0,
      totalCoins: levelData.coins.length,
      doorUnlocked: false,
      paused: false
    };

    this.particles = [];
    this.lastTime = 0;
    this.animationId = null;
    this.audioAvailable = false;
    this._audioErrorLogged = false;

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

    // Also respond to global EventBus commands (if present) -> intentionally tight coupling
    if (window.eventBus) {
      this._ebForcePause = () => this.pause();
      this._ebResume = () => this.resume();
      window.eventBus.on('forcePause', this._ebForcePause);
      window.eventBus.on('resume', this._ebResume);
    }
  }

  destroy() {
    window.removeEventListener('keydown', this.keydownFn);
    window.removeEventListener('keyup', this.keyupFn);
    window.removeEventListener('playTone', this.soundFn);

    if (window.eventBus) {
      window.eventBus.off('forcePause', this._ebForcePause);
      window.eventBus.off('resume', this._ebResume);
    }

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
    this.updateMovingPlatforms();

    // Evaluate horizontal movement and collisions
    this.player.updateX(this.keys);
    this.checkCollisionsX();

    // Evaluate vertical movement and collisions
    this.player.updateY(this.keys);
    this.checkCollisionsY();

    this.applyMovingPlatformCarry();

    if (this.checkHazards()) {
      return;
    }

    // Floor death detection (falling off map)
    if (this.player.y > this.canvas.height + 100) {
      this.playSound('death');
      this.onDeath();
      return;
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

          // Emit EventBus signal for external listeners (intentional cross-module coupling)
          if (window.eventBus) {
            window.eventBus.emit('coinCollected', { count: this.state.coinsCollected, total: this.state.totalCoins });
          }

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
        // Notify both callback and EventBus (demonstrates event-driven + coupled callbacks)
        if (window.eventBus) window.eventBus.emit('doorReached', { levelId: this.level.id || null });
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
    this.getSolidPlatforms().forEach(p => {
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
    this.player.ridingPlatform = null;

    this.getSolidPlatforms().forEach(p => {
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
          this.player.ridingPlatform = p;
        }
        // Jumping Up -> hit ceiling
        else if (this.player.vy < 0) {
          this.player.y = rect.y + rect.height;
        }

        this.player.vy = 0;
      }
    });
  }

  getSolidPlatforms() {
    return [...this.level.platforms, ...this.movingPlatforms];
  }

  updateMovingPlatforms() {
    this.movingPlatforms.forEach(platform => {
      platform.deltaX = 0;
      platform.deltaY = 0;

      if (platform.axis === 'y') {
        const nextY = platform.y + (platform.speed * platform.direction);
        const minY = platform.startY + Math.min(0, platform.range || 0);
        const maxY = platform.startY + Math.max(0, platform.range || 0);

        if (nextY <= minY || nextY >= maxY) {
          platform.direction *= -1;
        }

        const updatedY = platform.y + (platform.speed * platform.direction);
        platform.deltaY = updatedY - platform.y;
        platform.y = updatedY;
      } else {
        const nextX = platform.x + (platform.speed * platform.direction);
        const minX = platform.startX + Math.min(0, platform.range || 0);
        const maxX = platform.startX + Math.max(0, platform.range || 0);

        if (nextX <= minX || nextX >= maxX) {
          platform.direction *= -1;
        }

        const updatedX = platform.x + (platform.speed * platform.direction);
        platform.deltaX = updatedX - platform.x;
        platform.x = updatedX;
      }
    });
  }

  applyMovingPlatformCarry() {
    if (this.player.ridingPlatform && this.player.grounded) {
      this.player.x += this.player.ridingPlatform.deltaX || 0;
      this.player.y += this.player.ridingPlatform.deltaY || 0;
    }
  }

  checkHazards() {
    for (const hazard of this.hazards) {
      const hazardBox = { x: hazard.x, y: hazard.y, width: hazard.w, height: hazard.h };
      if (this.checkAABB(this.player.getHitbox(), hazardBox)) {
        this.playSound('death');
        this.onDeath();
        return true;
      }
    }

    return false;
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

  getThemeBackdropImage(theme) {
    if (!this.themeBackdropImages) {
      this.themeBackdropImages = {};
    }

    if (this.themeBackdropImages[theme]) {
      return this.themeBackdropImages[theme];
    }

    const svg = this.getThemeBackdropSvg(theme);
    const image = new Image();
    image.src = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
    this.themeBackdropImages[theme] = image;
    return image;
  }

  getThemeBackdropSvg(theme) {
    const scenes = {
      basement: `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <defs>
            <linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#07111f" />
              <stop offset="100%" stop-color="#111827" />
            </linearGradient>
          </defs>
          <rect width="800" height="600" fill="url(#b)"/>
          <rect y="460" width="800" height="140" fill="#0b1220"/>
          <g opacity="0.35" stroke="#94a3b8" stroke-width="4">
            <line x1="60" y1="70" x2="60" y2="520"/>
            <line x1="180" y1="70" x2="180" y2="520"/>
            <line x1="300" y1="70" x2="300" y2="520"/>
            <line x1="420" y1="70" x2="420" y2="520"/>
            <line x1="540" y1="70" x2="540" y2="520"/>
            <line x1="660" y1="70" x2="660" y2="520"/>
          </g>
          <g opacity="0.25" fill="#cbd5e1">
            <rect x="70" y="120" width="110" height="12" rx="6"/>
            <rect x="320" y="95" width="180" height="12" rx="6"/>
            <rect x="580" y="135" width="150" height="12" rx="6"/>
          </g>
          <circle cx="640" cy="110" r="44" fill="#fde68a" opacity="0.12"/>
          <circle cx="640" cy="110" r="18" fill="#fbbf24" opacity="0.35"/>
        </svg>
      `,
      'service-shaft': `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <defs>
            <linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1f1a17" />
              <stop offset="100%" stop-color="#0f172a" />
            </linearGradient>
          </defs>
          <rect width="800" height="600" fill="url(#s)"/>
          <g opacity="0.32" fill="none" stroke="#f59e0b" stroke-width="8">
            <rect x="70" y="40" width="660" height="520" rx="14"/>
            <rect x="120" y="100" width="560" height="400" rx="10"/>
          </g>
          <g opacity="0.18" fill="#fbbf24">
            <rect x="130" y="70" width="540" height="16" rx="8"/>
            <rect x="130" y="514" width="540" height="16" rx="8"/>
            <rect x="130" y="160" width="540" height="8" rx="4"/>
            <rect x="130" y="250" width="540" height="8" rx="4"/>
            <rect x="130" y="340" width="540" height="8" rx="4"/>
            <rect x="130" y="430" width="540" height="8" rx="4"/>
          </g>
          <g opacity="0.28" stroke="#d97706" stroke-width="6">
            <line x1="400" y1="40" x2="400" y2="560"/>
            <line x1="230" y1="40" x2="230" y2="560"/>
            <line x1="570" y1="40" x2="570" y2="560"/>
          </g>
        </svg>
      `,
      'fire-escape': `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <defs>
            <linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#240606" />
              <stop offset="100%" stop-color="#111827" />
            </linearGradient>
          </defs>
          <rect width="800" height="600" fill="url(#f)"/>
          <g opacity="0.35" fill="#cbd5e1">
            <rect x="40" y="70" width="110" height="120" rx="6"/>
            <rect x="180" y="60" width="120" height="140" rx="6"/>
            <rect x="330" y="80" width="120" height="120" rx="6"/>
            <rect x="480" y="55" width="120" height="150" rx="6"/>
            <rect x="630" y="75" width="120" height="125" rx="6"/>
          </g>
          <g opacity="0.32" stroke="#f97316" stroke-width="7">
            <line x1="100" y1="120" x2="100" y2="560"/>
            <line x1="170" y1="140" x2="170" y2="560"/>
            <line x1="100" y1="210" x2="170" y2="210"/>
            <line x1="100" y1="300" x2="170" y2="300"/>
            <line x1="100" y1="390" x2="170" y2="390"/>
            <line x1="100" y1="480" x2="170" y2="480"/>
          </g>
          <circle cx="675" cy="110" r="36" fill="#fb923c" opacity="0.15"/>
        </svg>
      `,
      'construction-site': `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <defs>
            <linearGradient id="c" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2a1800" />
              <stop offset="100%" stop-color="#0f172a" />
            </linearGradient>
          </defs>
          <rect width="800" height="600" fill="url(#c)"/>
          <g opacity="0.26" fill="#fbbf24">
            <rect x="0" y="500" width="800" height="20"/>
            <rect x="0" y="540" width="800" height="14"/>
          </g>
          <g opacity="0.28" stroke="#f59e0b" stroke-width="10" fill="none">
            <line x1="140" y1="70" x2="140" y2="560"/>
            <line x1="140" y1="90" x2="620" y2="90"/>
            <line x1="620" y1="90" x2="730" y2="160"/>
            <line x1="620" y1="90" x2="620" y2="40"/>
          </g>
          <g opacity="0.26" fill="#fef08a">
            <rect x="40" y="120" width="220" height="18" rx="6"/>
            <rect x="520" y="180" width="200" height="18" rx="6"/>
          </g>
        </svg>
      `,
      'rooftop-relay': `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <defs>
            <linearGradient id="r" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#020617" />
              <stop offset="100%" stop-color="#1e293b" />
            </linearGradient>
          </defs>
          <rect width="800" height="600" fill="url(#r)"/>
          <g opacity="0.25" fill="#94a3b8">
            <rect x="40" y="440" width="80" height="120"/>
            <rect x="140" y="400" width="70" height="160"/>
            <rect x="230" y="460" width="100" height="100"/>
            <rect x="350" y="390" width="110" height="170"/>
            <rect x="480" y="430" width="90" height="130"/>
            <rect x="590" y="370" width="120" height="190"/>
          </g>
          <g opacity="0.3" stroke="#c4b5fd" stroke-width="8" fill="none">
            <line x1="650" y1="100" x2="650" y2="540"/>
            <line x1="610" y1="150" x2="690" y2="150"/>
            <line x1="600" y1="220" x2="700" y2="220"/>
            <line x1="590" y1="290" x2="710" y2="290"/>
          </g>
          <circle cx="700" cy="90" r="38" fill="#f8fafc" opacity="0.14"/>
          <circle cx="700" cy="90" r="18" fill="#e2e8f0" opacity="0.26"/>
        </svg>
      `,
      'skyline-heist': `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <defs>
            <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#020617" />
              <stop offset="100%" stop-color="#111827" />
            </linearGradient>
          </defs>
          <rect width="800" height="600" fill="url(#sh)"/>
          <g opacity="0.26" fill="#94a3b8">
            <rect x="0" y="410" width="60" height="190"/>
            <rect x="75" y="340" width="80" height="260"/>
            <rect x="165" y="380" width="75" height="220"/>
            <rect x="250" y="310" width="95" height="290"/>
            <rect x="360" y="360" width="70" height="240"/>
            <rect x="445" y="290" width="105" height="310"/>
            <rect x="565" y="330" width="80" height="270"/>
            <rect x="660" y="260" width="100" height="340"/>
          </g>
          <g opacity="0.28" fill="#38bdf8">
            <rect x="20" y="460" width="20" height="80"/>
            <rect x="95" y="390" width="20" height="140"/>
            <rect x="190" y="430" width="18" height="100"/>
            <rect x="280" y="350" width="22" height="180"/>
            <rect x="380" y="400" width="18" height="130"/>
            <rect x="490" y="320" width="22" height="210"/>
            <rect x="605" y="360" width="18" height="170"/>
            <rect x="705" y="290" width="22" height="240"/>
          </g>
          <g opacity="0.2" stroke="#a855f7" stroke-width="6">
            <line x1="60" y1="120" x2="740" y2="120"/>
            <line x1="110" y1="170" x2="690" y2="170"/>
            <line x1="170" y1="220" x2="630" y2="220"/>
          </g>
          <circle cx="695" cy="95" r="34" fill="#f8fafc" opacity="0.12"/>
          <circle cx="695" cy="95" r="15" fill="#22d3ee" opacity="0.2"/>
        </svg>
      `,
      neutral: `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
          <rect width="800" height="600" fill="#0f172a"/>
          <circle cx="640" cy="110" r="40" fill="#60a5fa" opacity="0.1"/>
        </svg>
      `
    };

    return scenes[theme] || scenes.neutral;
  }

  drawThemeBackdrop(palette, w, h) {
    const backdropImage = this.getThemeBackdropImage(this.level.theme || 'neutral');
    if (backdropImage.complete && backdropImage.naturalWidth > 0) {
      this.ctx.drawImage(backdropImage, 0, 0, w, h);
    } else {
      const sky = this.ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, palette.top);
      sky.addColorStop(1, palette.bottom);
      this.ctx.fillStyle = sky;
      this.ctx.fillRect(0, 0, w, h);
    }

    this.ctx.fillStyle = palette.haze;
    this.ctx.fillRect(0, 0, w, h);

    this.ctx.fillStyle = palette.detail;

    switch (this.level.theme) {
      case 'basement':
        for (let y = 60; y < h; y += 90) {
          this.ctx.fillRect(0, y, w, 2);
        }
        break;
      case 'service-shaft':
        for (let x = 30; x < w; x += 80) {
          this.ctx.fillRect(x, 0, 10, h);
        }
        break;
      case 'fire-escape':
        for (let y = 90; y < h; y += 70) {
          this.ctx.fillRect(0, y, w, 4);
        }
        break;
      case 'construction-site':
        for (let y = h - 120; y < h; y += 30) {
          this.ctx.fillRect(0, y, w, 3);
        }
        break;
      case 'rooftop-relay':
        for (let x = 10; x < w; x += 70) {
          this.ctx.fillRect(x, h - 120, 28, 80);
        }
        break;
      case 'skyline-heist':
        for (let x = 20; x < w; x += 90) {
          this.ctx.fillRect(x, h - 150, 18, 120);
          this.ctx.fillRect(x + 28, h - 210, 10, 180);
        }
        for (let y = 100; y < 240; y += 40) {
          this.ctx.fillRect(0, y, w, 2);
        }
        break;
      default:
        for (let iy = 0; iy < h; iy += 50) {
          this.ctx.fillRect(0, iy, w, 1);
        }
        break;
    }
  }

  getThemePalette() {
    const theme = this.level.theme || 'neutral';

    const palettes = {
      basement: {
        top: '#060b14',
        bottom: '#111827',
        haze: 'rgba(96, 165, 250, 0.10)',
        detail: 'rgba(148, 163, 184, 0.14)',
        platform: '#1f2937',
        platformTop: '#334155',
        platformBorder: '#475569',
        doorLocked: '#7f1d1d',
        doorOpen: '#22c55e'
      },
      'service-shaft': {
        top: '#171412',
        bottom: '#0f172a',
        haze: 'rgba(245, 158, 11, 0.10)',
        detail: 'rgba(251, 191, 36, 0.12)',
        platform: '#334155',
        platformTop: '#64748b',
        platformBorder: '#475569',
        doorLocked: '#991b1b',
        doorOpen: '#34d399'
      },
      'fire-escape': {
        top: '#220707',
        bottom: '#111827',
        haze: 'rgba(248, 113, 113, 0.12)',
        detail: 'rgba(251, 146, 60, 0.14)',
        platform: '#2f3a4f',
        platformTop: '#8b5e34',
        platformBorder: '#92400e',
        doorLocked: '#7f1d1d',
        doorOpen: '#f97316'
      },
      'construction-site': {
        top: '#271700',
        bottom: '#0f172a',
        haze: 'rgba(251, 191, 36, 0.12)',
        detail: 'rgba(234, 179, 8, 0.16)',
        platform: '#3f3f46',
        platformTop: '#a16207',
        platformBorder: '#78350f',
        doorLocked: '#7f1d1d',
        doorOpen: '#f59e0b'
      },
      'rooftop-relay': {
        top: '#020617',
        bottom: '#1e293b',
        haze: 'rgba(34, 211, 238, 0.10)',
        detail: 'rgba(196, 181, 253, 0.12)',
        platform: '#1f2937',
        platformTop: '#475569',
        platformBorder: '#334155',
        doorLocked: '#581c87',
        doorOpen: '#38bdf8'
      },
      'skyline-heist': {
        top: '#020617',
        bottom: '#111827',
        haze: 'rgba(168, 85, 247, 0.10)',
        detail: 'rgba(56, 189, 248, 0.12)',
        platform: '#111827',
        platformTop: '#7c3aed',
        platformBorder: '#2563eb',
        doorLocked: '#1d4ed8',
        doorOpen: '#22d3ee'
      },
      neutral: {
        top: '#0f172a',
        bottom: '#020617',
        haze: 'rgba(59, 130, 246, 0.08)',
        detail: 'rgba(255, 255, 255, 0.04)',
        platform: '#1e293b',
        platformTop: '#475569',
        platformBorder: '#334155',
        doorLocked: '#991b1b',
        doorOpen: '#10b981'
      }
    };

    return palettes[theme] || palettes.neutral;
  }

  draw() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const palette = this.getThemePalette();

    // Clear frame
    this.ctx.clearRect(0, 0, w, h);

    this.drawThemeBackdrop(palette, w, h);

    // Draw Platforms
    this.level.platforms.forEach(p => {
      // body
      this.ctx.fillStyle = palette.platform;
      this.ctx.fillRect(p.x, p.y, p.w, p.h);

      // Neon top lip
      this.ctx.fillStyle = palette.platformTop;
      this.ctx.fillRect(p.x, p.y, p.w, 4);

      // outline bounds
      this.ctx.strokeStyle = palette.platformBorder;
      this.ctx.strokeRect(p.x, p.y, p.w, p.h);
    });

    this.movingPlatforms.forEach(p => {
      this.ctx.fillStyle = palette.doorOpen;
      this.ctx.fillRect(p.x, p.y, p.w, p.h);
      this.ctx.fillStyle = palette.platformTop;
      this.ctx.fillRect(p.x, p.y, p.w, 3);
      this.ctx.strokeStyle = palette.doorOpen;
      this.ctx.strokeRect(p.x, p.y, p.w, p.h);
    });

    this.hazards.forEach(hazard => {
      this.ctx.fillStyle = 'rgba(239, 68, 68, 0.75)';
      this.ctx.fillRect(hazard.x, hazard.y, hazard.w, hazard.h);
      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      this.ctx.fillRect(hazard.x, hazard.y + 2, hazard.w, 1);
    });

    // Draw Door
    const d = this.level.door;

    // Door Frame
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(d.x, d.y, d.w, d.h);

    if (this.state.doorUnlocked) {
      // Glowing unlocked interior
      this.ctx.fillStyle = palette.doorOpen;
      this.ctx.shadowColor = palette.doorOpen;
      this.ctx.shadowBlur = 15;

      const pulse = 10 + Math.sin(performance.now() / 150) * 5;
      this.ctx.shadowBlur = pulse; // Animate glow pulse

    } else {
      // Blocked red interior
      this.ctx.fillStyle = palette.doorLocked;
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
    // Use a shared global audio manager to avoid re-creating AudioContext across engine instances
    try {
      if (!window.__sharedAudio) window.__sharedAudio = { initialized: false, audioAvailable: false, _audioErrorLogged: false };
      const shared = window.__sharedAudio;

      if (shared.initialized) {
        this.audioCtx = shared.audioCtx;
        this.audioAvailable = shared.audioAvailable;
        this._audioErrorLogged = shared._audioErrorLogged;
        return;
      }

      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        shared.initialized = true;
        shared.audioAvailable = false;
        window.__sharedAudio = shared;
        this.audioAvailable = false;
        return;
      }

      try {
        const ctx = new AudioContext();
        shared.audioCtx = ctx;
        shared.audioAvailable = true;
        shared._audioErrorLogged = false;
      } catch (e) {
        shared.audioAvailable = false;
        if (!shared._audioErrorLogged) {
          console.warn('[AudioManager] AudioContext init failed:', e && e.message ? e.message : e);
          shared._audioErrorLogged = true;
        }
      }

      shared.initialized = true;
      window.__sharedAudio = shared;

      this.audioCtx = shared.audioCtx;
      this.audioAvailable = shared.audioAvailable;
      this._audioErrorLogged = shared._audioErrorLogged;
    } catch (e) {
      if (!this._audioErrorLogged) console.warn('[GameEngine] initAudio unexpected error', e && e.message ? e.message : e);
      this.audioAvailable = false;
      this._audioErrorLogged = true;
    }
  }

  playSound(type) {
    if (!this.audioAvailable || !this.audioCtx) return;

    try {
      if (this.audioCtx.state === 'suspended') return;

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

      // Broadcast sound play on global EventBus too (if present)
      if (window.eventBus) {
        window.eventBus.emit('soundPlayed', { type });
      }
    } catch (e) {
      this.audioAvailable = false;
      // Record error globally so future engine instances won't spam
      if (window.__sharedAudio) {
        window.__sharedAudio.audioAvailable = false;
        window.__sharedAudio._audioErrorLogged = true;
      }
      if (!this._audioErrorLogged) {
        console.warn('[GameEngine] Audio playback failed:', e && e.message ? e.message : e);
        this._audioErrorLogged = true;
      }
    }
  }
}
