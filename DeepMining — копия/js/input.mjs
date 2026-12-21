import { inside, isDeposit } from './field.mjs';

const directions = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] };

export class FieldInput {
  constructor(canvas, game, graphics, unlockAudio) {
    this.game = game;
    this.graphics = graphics;
    this.unlockAudio = unlockAudio;
    this.canvas = canvas;
    this.clear();
    canvas.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' || event.pointerId === this.pointerId) this.track(event);
    });
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary) return;
      unlockAudio();
      if (event.pointerType !== 'mouse') {
        event.preventDefault();
        this.pointerId = event.pointerId;
        canvas.setPointerCapture(event.pointerId);
      }
      this.track(event);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      canvas.addEventListener(type, event => {
        if (event.pointerId === this.pointerId) this.clear();
      });
    }
    canvas.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse' && this.mode === 'mouse') this.clear();
    });
    canvas.addEventListener('blur', () => { if (this.mode === 'keyboard') this.clear(); });
    canvas.addEventListener('keydown', event => this.key(event));
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('scroll', () => { if (this.mode === 'mouse') this.clear(); }, { passive: true });
  }

  clear() {
    if (this.pointerId !== null && this.pointerId !== undefined && this.canvas.hasPointerCapture(this.pointerId)) {
      this.canvas.releasePointerCapture(this.pointerId);
    }
    this.pointerId = null;
    this.point = null;
    this.active = false;
    this.mode = '';
  }

  track(event) {
    this.mode = event.pointerType;
    this.point = this.graphics.point(event);
    this.active = true;
  }

  key(event) {
    const direction = directions[event.key];
    if (!direction && event.code !== 'Space') return;
    event.preventDefault();
    if (event.repeat && !direction) return;
    this.unlockAudio();
    if (this.mode !== 'keyboard') {
      this.active = false;
      const first = this.game.state.field.find(isDeposit);
      this.point = first ? {x:first.x,y:first.y} : {x:500,y:300};
    }
    this.mode = 'keyboard';
    if (!direction) {
      this.active = !this.active;
      return;
    }
    const [dx,dy] = direction;
    let best = Infinity, next = this.point;
    for (const site of this.game.state.field) {
      if (!isDeposit(site)) continue;
      const x = site.x - this.point.x, y = site.y - this.point.y;
      const along = x * dx + y * dy;
      if (along <= 12) continue;
      const score = along + 2.4 * Math.abs(y * dx - x * dy);
      if (score >= best) continue;
      best = score;
      next = {x:site.x,y:site.y};
    }
    this.point = next;
  }

  get cursor() { return inside(this.point) ? this.point : null; }
  get aim() { return this.active ? this.cursor : null; }
}
