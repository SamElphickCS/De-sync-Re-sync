export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.actions = new Set();
    this.clicked = null;

    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onKeyUp = (e) => this._handleKeyUp(e);
    this._onPointerDown = (e) => this._handlePointerDown(e);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('pointerdown', this._onPointerDown);
  }

  _handleKeyDown(e) {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }

    const wasHeld = this.held.has(code);
    this.held.add(code);

    if (e.repeat || wasHeld) return;

    if (code === 'Space') this.actions.add('jump');
    if (code === 'KeyF' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.actions.add('glitchTap');
    }
    if (code === 'KeyR') this.actions.add('resync');
    if (code === 'KeyT') this.actions.add('teleport');
    if (code === 'KeyE') this.actions.add('pulse');
    if (code === 'KeyQ' || code === 'Tab') this.actions.add('cycleMode');
    if (code === 'Backspace') this.actions.add('resetStage');
    if (code === 'KeyM') this.actions.add('toggleMute');
    if (code === 'Enter') this.actions.add('startGame');

    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= 8) {
        this.actions.add(`mode_${n}`);
      }
    }
  }

  _handleKeyUp(e) {
    this.held.delete(e.code);
  }

  _handlePointerDown(e) {
    if (e.button !== 0) return;
    const rect = this.canvas.getBoundingClientRect();
    this.clicked = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    this.actions.add('pulse');
  }

  consumeAction(name) {
    if (this.actions.has(name)) {
      this.actions.delete(name);
      return true;
    }
    return false;
  }

  consumeDigitMode() {
    for (let i = 1; i <= 8; i++) {
      const k = `mode_${i}`;
      if (this.actions.has(k)) {
        this.actions.delete(k);
        return i - 1;
      }
    }
    return -1;
  }

  consumeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  clearActions() {
    this.actions.clear();
    this.clicked = null;
  }

  /**
   * Screen-aligned WASD mapped to isometric world coordinates:
   *   sx = (x - y) * TILE_W/2
   *   sy = (x + y) * TILE_H/2
   * Screen Up (-sy) => (-1, -1)
   * Screen Right (+sx) => (+1, -1)
   */
  getMoveVector() {
    let sx = 0;
    let sy = 0;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) sy -= 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) sy += 1;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) sx -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) sx += 1;

    if (sx === 0 && sy === 0) return { dx: 0, dy: 0 };

    // Convert screen vector (sx, sy) to isometric grid vector (dx, dy)
    let dx = sx + sy;
    let dy = sy - sx;
    const len = Math.hypot(dx, dy);
    if (len > 0.001) {
      dx /= len;
      dy /= len;
    }
    return { dx, dy };
  }
}
