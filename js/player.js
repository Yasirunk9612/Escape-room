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

    
    this.facingRight = true;

    
    this.image = new Image();
    this.image.src = 'assets/char.png';

    // Virtual identity injected globally
    try {
      this.vid = (window.virtualIdentity && window.virtualIdentity.generate()) || 'vid-unknown';
    } catch (e) {
      this.vid = 'vid-unknown';
    }
  }

  updateX(keys) {
    if (keys['ArrowLeft'] || keys['a']) {
      this.vx = -this.speed;
      this.facingRight = false;
    } else if (keys['ArrowRight'] || keys['d']) {
      this.vx = this.speed;
      this.facingRight = true;
    } else {
      this.vx = 0; 
    }

    // Prevent crouching walk
    if (this.crouching) {
      this.vx *= 0.3; 
    }

    this.x += this.vx;
  }

  updateY(keys) {
    const wantsCrouch = (keys['ArrowDown'] || keys['s']);
    const wantsJump = (keys['ArrowUp'] || keys['w'] || keys[' ']);

    if (wantsCrouch && !this.crouching) {
      this.crouching = true;
      this.y += (this.normalHeight - this.crouchHeight); 
      this.height = this.crouchHeight;
    } else if (!wantsCrouch && this.crouching) {
      this.crouching = false;
      this.y -= (this.normalHeight - this.crouchHeight); 
      this.height = this.normalHeight;
    }

    if (wantsCrouch) {
      if (this.vy < 0) this.vy = 0;
    }

    // Jump only when crouch is not being held.
    if (!wantsCrouch && wantsJump && this.grounded && !this.crouching) {
      this.vy = this.jumpPower;
      this.grounded = false;

      window.dispatchEvent(new CustomEvent('playTone', { detail: 'jump' }));

      if (window.eventBus) window.eventBus.emit('playerJump', { x: this.x, y: this.y, vid: this.vid });
    }

    // Apply gravity
    this.vy += this.gravity;
    if (this.vy > 15) this.vy = 15; 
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
    
    const breath = Math.sin(performance.now() / 200) * 1;

    
    if (this.image && this.image.complete && this.image.naturalHeight > 0) {
      ctx.save();
      
      ctx.translate(this.x + this.width / 2, this.y + this.height / 2);

      if (!this.facingRight) {
        ctx.scale(-1, 1);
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

      ctx.fillRect(this.x, this.y - breath, this.width, this.height + breath);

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
