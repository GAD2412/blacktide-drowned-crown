// Keyboard and mouse. held() for continuous controls (helm), tapped() for one-shot orders
// (fire, sail up/down, panels). The right mouse button or a left drag swings the camera.

export function createInput(el) {
  const down = new Set();
  const taps = new Set();
  const mouse = { dx: 0, dy: 0, wheel: 0, dragging: false, clicks: [] };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return; // typing a name
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (!down.has(e.code)) taps.add(e.code);
    down.add(e.code);
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => down.clear());
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    mouse.dragging = true;
    mouse.button = e.button;
    mouse.startX = e.clientX;
    mouse.startY = e.clientY;
    mouse.moved = 0;
  });
  addEventListener('pointerup', (e) => {
    if (mouse.dragging && mouse.moved < 6 && e.target === el) mouse.clicks.push({ x: e.clientX, y: e.clientY, button: e.button });
    mouse.dragging = false;
  });
  addEventListener('pointermove', (e) => {
    if (!mouse.dragging) return;
    mouse.dx += e.movementX;
    mouse.dy += e.movementY;
    mouse.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  });
  el.addEventListener('wheel', (e) => (mouse.wheel += Math.sign(e.deltaY)), { passive: true });
  return {
    mouse,
    held: (...codes) => codes.some((c) => down.has(c)),
    tapped: (...codes) => codes.some((c) => taps.has(c)),
    /** Call once per frame after the game has read its input. */
    endFrame() {
      taps.clear();
      mouse.dx = mouse.dy = mouse.wheel = 0;
      mouse.clicks.length = 0;
    },
    press(code) {
      taps.add(code);
    },
  };
}
