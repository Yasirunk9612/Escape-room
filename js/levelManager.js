export class LevelManager {
  static getLevel(levelNumber) {
    // A mapped array of layouts
    const levels = {
      1: {
        start: { x: 50, y: 400 },
        door: { x: 700, y: 400, w: 40, h: 60 }, // Right side floor
        platforms: [
          { x: -100, y: 460, w: 1000, h: 200 }, // Floor
          { x: 250, y: 360, w: 100, h: 20 }, // floating
        ],
        coins: [
          { x: 290, y: 320, collected: false },
          { x: 450, y: 420, collected: false },
          { x: 550, y: 420, collected: false }
        ]
      },
      2: {
        start: { x: 50, y: 400 },
        door: { x: 720, y: 140, w: 40, h: 60 }, // High top right
        platforms: [
          { x: -50, y: 460, w: 300, h: 200 }, // Floor 1
          { x: 320, y: 360, w: 80, h: 20 }, // Plat 1
          { x: 470, y: 260, w: 80, h: 20 }, // Plat 2
          { x: 650, y: 200, w: 200, h: 400 } // Target Floor
        ],
        coins: [
          { x: 180, y: 420, collected: false },
          { x: 350, y: 320, collected: false },
          { x: 420, y: 200, collected: false },
          { x: 500, y: 220, collected: false },
          { x: 680, y: 160, collected: false }
        ]
      },
      3: {
        start: { x: 50, y: 100 },
        door: { x: 700, y: 400, w: 40, h: 60 },
        platforms: [
          { x: 0, y: 160, w: 120, h: 20 }, // Start plat high up
          { x: 180, y: 240, w: 80, h: 20 },
          { x: 320, y: 320, w: 80, h: 20 },
          { x: 480, y: 400, w: 80, h: 20 }, // gap
          { x: 150, y: 460, w: 100, h: 20 }, // detour low
          { x: 650, y: 460, w: 200, h: 140 } // final floor
        ],
        coins: [
          { x: 80, y: 120, collected: false },
          { x: 210, y: 200, collected: false },
          { x: 350, y: 280, collected: false },
          { x: 190, y: 420, collected: false },
          { x: 510, y: 360, collected: false },
          { x: 670, y: 420, collected: false }
        ]
      }
    };

    const lvl = levels[levelNumber];
    // Deep copy so mutability doesn't break game restarts
    return lvl ? JSON.parse(JSON.stringify(lvl)) : null;
  }
}
