// Keyboard + pointer-drag input, normalised to a direction vector each frame.
export function createInput(canvas) {
  const keys = new Set();
  const drag = { active: false, x: 0, y: 0, dx: 0, dy: 0 };
  const pressed = new Set();

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    drag.active = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.dx = 0;
    drag.dy = 0;
    pressed.add('tap');
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag.active) return;
    drag.dx = event.clientX - drag.x;
    drag.dy = event.clientY - drag.y;
  });
  const endDrag = () => {
    drag.active = false;
    drag.dx = 0;
    drag.dy = 0;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  return {
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (x === 0 && y === 0 && drag.active) {
        const len = Math.hypot(drag.dx, drag.dy);
        if (len > 14) {
          x = drag.dx / len;
          y = drag.dy / len;
        }
      }
      return { x, y };
    },
    wasPressed(key) {
      return pressed.has(key);
    },
    endFrame() {
      pressed.clear();
    },
  };
}
