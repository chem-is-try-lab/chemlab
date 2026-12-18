/**
 * Dual Virtual Joystick (touch/mouse) + WASD / Arrow-key movement controller.
 * Also handles Space / Enter triggers for nearby proximity prompts.
 */
export class MovementController {
  constructor(mountEl, { onActionPress } = {}) {
    this.onActionPress = onActionPress;
    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.activePointerId = null;
    this.maxRadius = 32;
    this.enabled = false;
    this.isTouchDevice = Boolean(
      window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0
    );

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'joystick-wrap';
    this.rootEl.setAttribute('aria-label', 'Move character');
    this.rootEl.hidden = true;

    this.baseEl = document.createElement('div');
    this.baseEl.className = 'joystick-base';
    this.nubEl = document.createElement('div');
    this.nubEl.className = 'joystick-nub';
    this.baseEl.appendChild(this.nubEl);
    this.rootEl.appendChild(this.baseEl);
    mountEl.appendChild(this.rootEl);

    const updateStick = (clientX, clientY) => {
      const rect = this.baseEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > this.maxRadius) {
        dx = (dx / dist) * this.maxRadius;
        dy = (dy / dist) * this.maxRadius;
      }
      this.nubEl.style.transform = `translate(${dx}px, ${dy}px)`;
      // Screen up is negative clientY -> positive movement Y
      this.joyVec.x = dist > 4 ? dx / this.maxRadius : 0;
      this.joyVec.y = dist > 4 ? -dy / this.maxRadius : 0;
    };

    const resetStick = () => {
      this.activePointerId = null;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      this.nubEl.style.transform = 'translate(0px, 0px)';
    };

    this.baseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      this.baseEl.setPointerCapture?.(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    this.baseEl.addEventListener('pointermove', (e) => {
      if (this.activePointerId !== e.pointerId) return;
      updateStick(e.clientX, e.clientY);
    });
    this.baseEl.addEventListener('pointerup', (e) => {
      if (this.activePointerId === e.pointerId) resetStick();
    });
    this.baseEl.addEventListener('pointercancel', resetStick);

    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this.isTouchDevice) {
        this.isTouchDevice = true;
        this._syncDisplay();
      }
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const code = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
        this.keys.add(code);
      } else if ((code === 'Space' || code === 'Enter') && tag !== 'BUTTON') {
        if (!this.enabled) return;
        const handled = this.onActionPress?.();
        if (handled) e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      resetStick();
    });
  }

  _syncDisplay() {
    this.rootEl.hidden = !(this.enabled && this.isTouchDevice);
  }

  setVisible(visible) {
    this.enabled = Boolean(visible);
    this._syncDisplay();
    if (!this.enabled) {
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      this.nubEl.style.transform = 'translate(0px, 0px)';
    }
  }

  getVector() {
    if (!this.enabled) return { x: 0, y: 0 };
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;

    const vx = kx !== 0 || ky !== 0 ? kx : this.joyVec.x;
    const vy = kx !== 0 || ky !== 0 ? ky : this.joyVec.y;
    const mag = Math.hypot(vx, vy);
    if (mag < 0.05) return { x: 0, y: 0 };
    if (mag > 1) return { x: vx / mag, y: vy / mag };
    return { x: vx, y: vy };
  }
}
