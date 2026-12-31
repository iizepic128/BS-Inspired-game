// Keyboard and mouse. Produces the plain input object the player expects, once per physics step.

const MOUSE_SENSITIVITY = 0.0022;
const KEY_LOOK_SPEED = 1.8; // radians per second for the arrow keys

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.jumpQueued = false;
    this.useQueued = false;
    this.pruneQueued = false;
    this.storeQueued = false;
    this.traceQueued = false;
    this.locked = false;
    this.dragging = false;   // fallback look: hold the mouse button and drag, if pointer lock is refused

    window.addEventListener("keydown", e => {
      if (e.code === "Space") { this.jumpQueued = true; e.preventDefault(); }
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code === "KeyE" && !e.repeat) this.useQueued = true;
      if (e.code === "KeyQ" && !e.repeat) this.pruneQueued = true;
      if (e.code === "KeyF" && !e.repeat) this.storeQueued = true;
      if (e.code === "KeyT" && !e.repeat) this.traceQueued = true;
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", e => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());
    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) this.ignoreMouse = 2; // the first moves after capture jump; skip them
    });
    canvas.addEventListener("mousedown", e => {
      // Click taps the fork, as E does (Spark: [Click / E]). Without pointer lock, the button drags to look.
      if (this.locked && e.button === 0) this.useQueued = true;
      else this.dragging = true;
    });
    window.addEventListener("mouseup", () => { this.dragging = false; });
    document.addEventListener("mousemove", e => {
      if (!this.locked && !this.dragging) return;
      if (this.ignoreMouse > 0) { this.ignoreMouse -= 1; return; }
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    });
  }

  // Must be called from a click. Some embedded viewers refuse pointer lock; dragging still works then.
  lock() {
    try {
      const result = this.canvas.requestPointerLock?.();
      result?.catch?.(() => {});
    } catch {
      // refused: drag-to-look remains
    }
  }

  sample(dt) {
    const k = c => (this.keys.has(c) ? 1 : 0);
    const input = {
      forward: k("KeyW") - k("KeyS"),
      right: k("KeyD") - k("KeyA"),
      lookX: this.mouseX * MOUSE_SENSITIVITY + (k("ArrowRight") - k("ArrowLeft")) * KEY_LOOK_SPEED * dt,
      lookY: this.mouseY * MOUSE_SENSITIVITY + (k("ArrowDown") - k("ArrowUp")) * KEY_LOOK_SPEED * dt,
      jump: this.jumpQueued,
      use: this.useQueued,
      prune: this.pruneQueued,
      store: this.storeQueued,
      trace: this.traceQueued,
      sprint: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")
    };
    this.mouseX = 0;
    this.mouseY = 0;
    this.jumpQueued = false;
    this.useQueued = false;
    this.pruneQueued = false;
    this.storeQueued = false;
    this.traceQueued = false;
    return input;
  }
}
