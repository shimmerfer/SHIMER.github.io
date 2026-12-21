import { config } from './economy.mjs';

export const rockScale = .84;
export const spawnRetry = 220;
const bounds = { left: 74, right: 926, top: 96, bottom: 531 };

export function isRockPosition(point) {
  const { x, y } = point;
  const left = bounds.left + Math.max(0,166-y)*.92 + Math.max(0,y-464)*.62;
  const right = bounds.right - Math.max(0,144-y)*.7 - Math.max(0,y-459)*1.38;
  return y >= bounds.top && y <= bounds.bottom && x >= left && x <= right;
}

export function rocksOverlap(a,b) {
  const dx = (a.x-b.x)/96;
  const dy = (a.y-b.y)/81;
  return dx*dx + dy*dy < 1;
}

export function isDeposit(slot) {
  return slot?.layer >= 0 && Number.isFinite(slot.x) && Number.isFinite(slot.y);
}

export function findRockPosition(occupied, random, reserved, previous) {
  const phaseX = random(), phaseY = random();
  // Two offset irrational strides cover even narrow gaps without snapping new deposits to a grid.
  for (let attempt=0;attempt<220;attempt++) {
    const point = {
      x: bounds.left + ((phaseX + attempt*.7548776662)%1)*(bounds.right-bounds.left),
      y: bounds.top + ((phaseY + attempt*.5698402910)%1)*(bounds.bottom-bounds.top),
    };
    if (!isRockPosition(point) || reserved?.(point)
      || (previous && distance(point,previous) < 70)) continue;
    if (!occupied.some(other=>rocksOverlap(point,other))) return point;
  }
  return null;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function inside(point) {
  return point && point.x >= 0 && point.x <= config.fieldWidth && point.y >= 0 && point.y <= config.fieldHeight;
}
