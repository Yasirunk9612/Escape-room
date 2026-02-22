export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 30;
    this.normalHeight = 50;
    this.crouchHeight = 25;
    this.height = this.normalHeight;

    this.vx = 0;
    this.vy = 0;
    this.speed = 5;
    this.jumpPower = -12;
    this.gravity = 0.6;

    this.grounded = false;
    this.crouching = false;
    this.color = '#3b82f6';

    // Track visual orientation state
    this.facingRight = true;

    // Initialize HTML Image Element mapping char.png
    this.image = new Image();
    this.image.src = 'assets/char.png';
  }

  updateX(keys) {
    if (keys['ArrowLeft'] || keys['a']) {
      this.vx = -this.speed;
      this.facingRight = false;
    } else if (keys['ArrowRight'] || keys['d']) {
      this.vx = this.speed;
      this.facingRight = true;
    } else {
      this.vx = 0; // stop instantly for tight platforming
    }

    // Prevent crouching walk
    if (this.crouching) {
      this.vx *= 0.3; // Much slower when crouching
    }

    this.x += this.vx;
  }

  updateY(keys) {
    // Jump logic
    if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && this.grounded && !this.crouching) {
      this.vy = this.jumpPower;
      this.grounded = false;

      // Dispatch sound event handled by engine
      window.dispatchEvent(new CustomEvent('playTone', { detail: 'jump' }));
    }

    // Crouch logic
    const wantsCrouch = (keys['ArrowDown'] || keys['s']);
    if (wantsCrouch && !this.crouching) {
      this.crouching = true;
      this.y += (this.normalHeight - this.crouchHeight); // shift top boundary down
      this.height = this.crouchHeight;
    } else if (!wantsCrouch && this.crouching) {
      this.crouching = false;
      this.y -= (this.normalHeight - this.crouchHeight); // shift top boundary up
      this.height = this.normalHeight;
    }

    // Apply gravity
    this.vy += this.gravity;
    if (this.vy > 15) this.vy = 15; // terminal velocity
    this.y += this.vy;
  }

  getHitbox() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height
    };
  }

  draw(ctx) {
    // Animated subtle breathing effect
    const breath = Math.sin(performance.now() / 200) * 1;

    // Optional: Render Image if loaded, else fallback to box
    if (this.image && this.image.complete && this.image.naturalHeight > 0) {
      ctx.save();
      // Scale rendering from the center vertexes to prevent jitter
      ctx.translate(this.x + this.width / 2, this.y + this.height / 2);

      if (!this.facingRight) {
        ctx.scale(-1, 1); // Flip horizontally depending on heading direction
      }

      // Draw relative payload on translation vertexes
      ctx.drawImage(
        this.image,
        -(this.width / 2),
        -(this.height / 2) - breath,
        this.width,
        this.height + breath
      );

      ctx.restore();
    } else {
      ctx.fillStyle = this.color;

      // Draw body box
      ctx.fillRect(this.x, this.y - breath, this.width, this.height + breath);

      // Draw basic "visor" 
      ctx.fillStyle = '#fff';
      const eyeW = 10;
      const eyeH = 6;
      const eyeY = this.y + 10 - breath;
      let eyeX;

      if (!this.facingRight) {
        eyeX = this.x + 2;
      } else {
        eyeX = this.x + this.width - eyeW - 2;
      }

      ctx.fillRect(eyeX, eyeY, eyeW, eyeH);
    }
  }
}
