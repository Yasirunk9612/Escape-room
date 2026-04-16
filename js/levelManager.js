export class LevelManager {
  static getLevel(levelNumber) {
    const levels = {
      1: {
        id: 1,
        name: 'Basement Hallway',
        theme: 'basement',
        start: { x: 50, y: 400 },
        door: { x: 700, y: 400, w: 40, h: 60 },
        platforms: [
          { x: -100, y: 460, w: 1000, h: 200 },
          { x: 250, y: 360, w: 100, h: 20 }
        ],
        coins: [
          { x: 290, y: 320, collected: false },
          { x: 450, y: 420, collected: false },
          { x: 550, y: 420, collected: false }
        ]
      },
      2: {
        id: 2,
        name: 'Service Shaft',
        theme: 'service-shaft',
        start: { x: 50, y: 400 },
        door: { x: 720, y: 140, w: 40, h: 60 },
        platforms: [
          { x: -50, y: 460, w: 300, h: 200 },
          { x: 320, y: 360, w: 80, h: 20 },
          { x: 470, y: 260, w: 80, h: 20 },
          { x: 650, y: 200, w: 200, h: 400 }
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
        id: 3,
        name: 'Fire Escape',
        theme: 'fire-escape',
        start: { x: 50, y: 100 },
        door: { x: 700, y: 240, w: 40, h: 60 },
        platforms: [
          { x: 0, y: 160, w: 120, h: 20 },
          { x: 120, y: 250, w: 95, h: 20 },
          { x: 250, y: 340, w: 95, h: 20 },
          { x: 380, y: 250, w: 95, h: 20 },
          { x: 510, y: 340, w: 95, h: 20 },
          { x: 640, y: 250, w: 95, h: 20 },
          { x: 160, y: 460, w: 120, h: 20 },
          { x: 300, y: 410, w: 120, h: 20 },
          { x: 440, y: 360, w: 120, h: 20 },
          { x: 550, y: 340, w: 120, h: 20 },
          { x: 650, y: 460, w: 200, h: 140 }
        ],
        coins: [
          { x: 80, y: 120, collected: false },
          { x: 165, y: 220, collected: false },
          { x: 300, y: 310, collected: false },
          { x: 425, y: 220, collected: false },
          { x: 550, y: 310, collected: false },
          { x: 665, y: 220, collected: false },
          { x: 190, y: 420, collected: false },
          { x: 360, y: 380, collected: false },
          { x: 520, y: 330, collected: false },
          { x: 680, y: 280, collected: false }
        ]
      },
      4: {
        id: 4,
        name: 'Construction Site',
        theme: 'construction-site',
        start: { x: 50, y: 400 },
        door: { x: 720, y: 250, w: 40, h: 60 },
        platforms: [
          { x: -80, y: 460, w: 200, h: 180 },
          //{ x: 155, y: 410, w: 90, h: 20 },
          { x: 295, y: 400, w: 90, h: 20 },
          //{ x: 435, y: 310, w: 90, h: 20 },
          //{ x: 575, y: 260, w: 90, h: 20 },
          { x: 690, y: 210, w: 85, h: 20 },
          //{ x: 635, y: 350, w: 165, h: 20 }
        ],
        movingPlatforms: [
          { x: 250, y: 430, w: 70, h: 20, axis: 'y', range: -220, speed: 1.8, direction: -1 },
          { x: 500, y: 350, w: 70, h: 20, axis: 'x', range: 170, speed: 1.4, direction: 1 }
        ],
        coins: [
          { x: 90, y: 420, collected: false },
          { x: 260, y: 300, collected: false },
          { x: 360, y: 390, collected: false },
          { x: 520, y: 330, collected: false },
          { x: 610, y: 290, collected: false },
          { x: 710, y: 240, collected: false },
          { x: 255, y: 190, collected: false },
          { x: 430, y: 150, collected: false },
          { x: 630, y: 210, collected: false }
        ]
      },
      5: {
        id: 5,
        name: 'Skyline Heist',
        theme: 'skyline-heist',
        start: { x: 50, y: 400 },
        door: { x: 720, y: 90, w: 40, h: 60 },
        platforms: [
          { x: -80, y: 460, w: 200, h: 180 },
          { x: 155, y: 410, w: 90, h: 20 },
          { x: 295, y: 360, w: 90, h: 20 },
          { x: 435, y: 310, w: 90, h: 20 },
          { x: 575, y: 260, w: 90, h: 20 },
          { x: 690, y: 240, w: 85, h: 20 },
          { x: 635, y: 150, w: 165, h: 20 }
        ],
        hazards: [
          { x: 128, y: 445, w: 24, h: 8, type: 'laser' },
          { x: 255, y: 395, w: 40, h: 8, type: 'laser' },
          { x: 395, y: 345, w: 40, h: 8, type: 'laser' },
          { x: 535, y: 295, w: 40, h: 8, type: 'laser' },
          //{ x: 670, y: 245, w: 20, h: 8, type: 'laser' }
        ],
        coins: [
          { x: 70, y: 420, collected: false },
          { x: 170, y: 370, collected: false },
          { x: 310, y: 320, collected: false },
          { x: 450, y: 270, collected: false },
          { x: 590, y: 220, collected: false },
          { x: 700, y: 170, collected: false },
          { x: 690, y: 100, collected: false }
        ]
      }
    };

    const lvl = levels[levelNumber];
    return lvl ? JSON.parse(JSON.stringify(lvl)) : null;
  }
}