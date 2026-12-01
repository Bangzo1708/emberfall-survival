// EMBERFALL — keyboard and mouse. Keeps the pressed set and turns it into the
// {mx, my, gather, attack, build, eat, cook} shape world.stepWorld wants.
// Edge-triggered actions (build, eat, cook, attack-click) are consumed once.
export function createInput() {
  const keys = new Set();
  let mouseDown = false;
  const once = new Set();
  let lastPointer = { x: 0, y: 0 };

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) once.add(e.key.toLowerCase());
    keys.add(e.key.toLowerCase());
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  function onMouseDown(e) {
    mouseDown = true;
    lastPointer = { x: e.clientX, y: e.clientY };
  }
  function onMouseUp() {
    mouseDown = false;
  }
  function onMouseMove(e) {
    lastPointer = { x: e.clientX, y: e.clientY };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);

  return {
    keys,
    get pointer() {
      return lastPointer;
    },
    pressed(key) {
      return keys.has(key);
    },
    /** True once for the frame after the key went down. */
    tapped(key) {
      return once.has(key);
    },
    /** Aim the player toward the last mouse position (screen space). */
    aimScreen() {
      return lastPointer;
    },
    read() {
      let mx = 0;
      let my = 0;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      let build = null;
      if (once.has('1')) build = 'campfire';
      else if (once.has('2')) build = 'shelter';
      else if (once.has('3')) build = 'spikes';
      return {
        mx, my,
        gather: keys.has('e'),
        attack: mouseDown || once.has(' '),
        build,
        eat: once.has('f'),
        cook: once.has('c'),
      };
    },
    endFrame() {
      once.clear();
    },
  };
}
