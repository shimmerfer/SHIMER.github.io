import { Game } from './game.mjs';
import { Graphics } from './graphics.mjs';
import { FieldInput } from './input.mjs';
import { Interface } from './ui.mjs';
import { MiningAudio } from './audio.mjs';
import { localSaves } from './storage.mjs';
import { isRockPosition } from './field.mjs';

const saves = localSaves();
const { state, status } = saves.load();
const relocatedSave = status === 'loaded' && state.field.some(slot=>slot.layer >= 0 && !isRockPosition(slot));
const game = new Game(state,onGameEvent);
const audio = new MiningAudio(state.settings);
const canvas = document.getElementById('field');
const art = new Graphics(canvas,game);
const input = new FieldInput(canvas,game,art,()=>audio.unlock());
const ui = new Interface(game,{
  clearAim: () => input.clear(),
  skipDescent,
  settings() {
    audio.unlock();
    audio.update();
    dirty = true;
    save();
  },
});

let dirty = relocatedSave || status === 'migrated';
let needsRender = false;
let previous = performance.now();
let readoutAt = 0;
let renderAt = 0;
let droneSoundAt = -Infinity;
let frame = 0;

if (status === 'legacy') ui.toast('Началась новая смена 2.0. Настройки звука перенесены.');
if (status === 'migrated') ui.toast('Смена перенесена: сохранение 2.1 оставлено как резервная копия.');
if (status === 'incompatible') ui.toast('Сохранение не удалось прочитать. Загружена новая смена.');

function save() {
  if (!dirty) return;
  const ok = saves.save(game.state);
  dirty = !ok;
  ui.save(ok);
}

function onGameEvent(type,detail) {
  const now = performance.now();
  art.event(type,detail,now);
  ui.event(type,detail);
  dirty = true;
  needsRender = true;
  if (type === 'impact') {
    const layers = detail.impacts.reduce((sum,hit)=>sum+hit.broken.length,0);
    if (detail.drone === undefined || now >= droneSoundAt) {
      if (detail.drone !== undefined) droneSoundAt = now+100;
      if (layers > 1) audio.play('chain');
      else if (layers) audio.play('break');
      else if (detail.drone !== undefined) audio.play('drone');
      else audio.play(detail.critical ? 'critical' : 'hit');
      if (layers) audio.play('loot');
    }
  }
  if (type === 'unlock' || type === 'buy' || type === 'rift') {
    audio.unlock();
    audio.play(type);
  }
  if (type === 'specialty') {
    audio.unlock();
    audio.play('buy');
  }
  if (['unlock','buy','rift','reset','priority','specialty','crew'].includes(type)) save();
}

function skipDescent() {
  art.transition = null;
  input.clear();
  ui.descent(null);
}

function step() {
  const now = performance.now();
  const travel = art.travel(now);
  game.step(Math.min(85,now-previous),travel ? null : input.aim);
  previous = now;
  const cursor = travel ? null : input.cursor;
  const targets = cursor ? game.nearby(cursor) : [];
  art.draw(now,cursor,targets,travel);
  ui.aim(cursor,targets);
  ui.descent(travel);
  if (needsRender && now >= renderAt) {
    ui.render();
    needsRender = false;
    renderAt = now+85;
  }
  if (now >= readoutAt) {
    readoutAt = now + 650;
    ui.rates();
  }
  frame = requestAnimationFrame(step);
}

window.addEventListener('pagehide',save);
window.addEventListener('keydown',event=>{
  if (event.key === 'Escape' && art.transition && !document.querySelector('dialog[open]')) skipDescent();
});
window.addEventListener('pointerdown',()=>audio.unlock(), { once:true, capture:true });
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    cancelAnimationFrame(frame);
    input.clear();
    save();
  } else {
    previous = performance.now();
    frame = requestAnimationFrame(step);
  }
});
setInterval(save,4500);
if (!document.hidden) frame = requestAnimationFrame(step);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
