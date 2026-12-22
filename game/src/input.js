// Keyboard + mouse input. Keys are tracked as a set; readInput() folds them
// into the {steer, throttle, brake, drift, useItem} shape physics wants.
// One-shot keys (pause, mute, restart, confirm) go through a queue the
// main loop drains, so a press is never lost between frames.

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = [];
  const mouse = { x: 0, y: 0, clicked: false, down: false, driveArmed: true };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyP', 'KeyM', 'KeyR',
    'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Enter', 'Tab',
    'Escape',
  ]);

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) pressedQueue.push(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 800,
    };
  }
  canvas.addEventListener('mousemove', (e) => Object.assign(mouse, toLogical(e)));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    Object.assign(mouse, toLogical(e));
    if (e.button === 2) { pressedQueue.push('MouseRight'); return; }
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
    mouse.driveArmed = true; // a fresh press may drive; a held menu click may not
  });

  return {
    mouse,
    read() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      // Mouse-only driving: hold to accelerate, mouse position steers
      // (centre = straight), right-click fires the item. Only a press that
      // began after the last release counts, so holding START can never
      // false-start the countdown.
      const mouseDrive = mouse.down && mouse.driveArmed;
      const mouseSteer = mouseDrive
        ? Math.max(-1, Math.min(1, (mouse.x - 640) / 340)) : 0;
      return {
        steer: Math.max(-1, Math.min(1,
          (right ? 1 : 0) - (left ? 1 : 0) + mouseSteer)),
        throttle: held.has('ArrowUp') || held.has('KeyW') || mouseDrive,
        brake: held.has('ArrowDown') || held.has('KeyS'),
        drift: held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight'),
        useItem: false, // one-shot, handled by main via drainPressed()
      };
    },
    // Drop every held key / queued press. Called when a race starts or the
    // menu returns, so a key held through a screen change (e.g. ArrowUp
    // while navigating the menu) cannot leak into the countdown.
    reset() {
      held.clear();
      pressedQueue.length = 0;
      mouse.clicked = false;
      if (mouse.down) mouse.driveArmed = false;
    },
    itemPressed() {
      return pressedQueue.includes('KeyE')
        || pressedQueue.includes('ControlLeft')
        || pressedQueue.includes('ControlRight');
    },
    drainPressed() {
      const out = [...pressedQueue];
      pressedQueue.length = 0;
      return out;
    },
    consumeClick() {
      const was = mouse.clicked;
      mouse.clicked = false;
      return was;
    },
  };
}
