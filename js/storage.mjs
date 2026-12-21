import {
  amountSlots, clamp, config, coreUpgrades, droneRoles, droneUpgrades, emptyLevels, emptySpecialties, globalUpgrades,
  layerDustMultiplier, mineralYield, ores, playerStats, refill, rockUpgrades, validRole,
} from './economy.mjs';
import { quarryV2 } from './balance-config.mjs';

const key = 'deep-mining-quarry-v3';
const previousKey = 'deep-mining-quarry-v2';
const legacyKey = 'deep-mining-expedition-v1';
const integer = (value, max = 1e15) => Number.isSafeInteger(value) ? clamp(value, 0, max) : 0;
const finite = (value, fallback, min, max) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
const balance = value => finite(value,0,0,Number.MAX_SAFE_INTEGER);
const zeros = () => ores.map(() => 0);

export function freshProgress() {
  const state = {
    version: 3, dust: 0, cores: 0, unlocked: 0, stock: zeros(),
    player: emptyLevels(globalUpgrades), rocks: ores.map(() => emptyLevels(rockUpgrades)),
    drones: emptyLevels(droneUpgrades), core: emptyLevels(coreUpgrades), priority: -1,
    specialties: emptySpecialties(), crew: [],
    run: { mined: zeros(), dust: 0 },
    lifetime: { mined: zeros(), dust: 0, strikes: 0, rifts: 0, cores: 0 },
    settings: { volume: 65, muted: false, particles: true, shake: true },
    field: [],
  };
  state.field = Array.from({ length: amountSlots(state) }, () => refill(0));
  return state;
}

function restoreSettings(target, source) {
  target.volume = Math.round(finite(source?.volume, target.volume, 0, 100));
  target.muted = source?.muted === true;
  target.particles = source?.particles !== false && source?.reduced !== true;
  target.shake = source?.shake !== false && source?.reduced !== true;
}

function restoreLevels(target, source, specs) {
  for (const { id, max, legacyMax } of specs) target[id] = integer(source?.[id], legacyMax ?? max);
}

function restoreProgress(saved) {
  const state = freshProgress();
  const migrating = saved.version === 2;
  state.unlocked = integer(saved.unlocked, ores.length - 1);
  state.dust = balance(saved.dust);
  state.cores = integer(saved.cores);
  state.priority = Number.isInteger(saved.priority) && saved.priority >= 0 && saved.priority <= state.unlocked ? saved.priority : -1;
  restoreLevels(state.player, saved.player, globalUpgrades);
  restoreLevels(state.drones, saved.drones, droneUpgrades);
  restoreLevels(state.core, saved.core, coreUpgrades);
  for (const id of Object.keys(state.specialties)) state.specialties[id] = integer(saved.specialties?.[id],droneRoles[id].max);
  state.crew = Array.from({length:state.drones.count},(_,index)=>validRole(state.specialties,saved.crew?.[index]));
  ores.forEach((ore, index) => {
    state.run.mined[index] = integer(saved.run?.mined?.[index]);
    state.lifetime.mined[index] = integer(saved.lifetime?.mined?.[index]);
    if (index > state.unlocked) return;
    state.stock[index] = balance(saved.stock?.[index]);
    if (migrating) state.stock[index] += finite(saved.fraction?.stock?.[index],0,0,1);
    const levels = state.rocks[index];
    restoreLevels(levels, saved.rocks?.[index], rockUpgrades);
    levels.slots = Math.min(ore.slots, levels.slots);
    levels.unlock = Number(index < state.unlocked);
    if (!index) levels.chance = 0;
  });
  state.run.dust = balance(saved.run?.dust);
  state.lifetime.dust = balance(saved.lifetime?.dust);
  for (const id of ['strikes', 'rifts', 'cores']) state.lifetime[id] = integer(saved.lifetime?.[id]);
  let pendingDust = migrating ? finite(saved.fraction?.dust,0,0,1) : 0;
  const globalDust = playerStats(state.player,state.core).dust;
  state.field = Array.from({ length: amountSlots(state) }, (_, index) => {
    const slot = saved.field?.[index];
    const top = integer(slot?.top, state.unlocked);
    const location = Number.isFinite(slot?.x) && Number.isFinite(slot?.y) ? { x:slot.x,y:slot.y } : {};
    if (slot?.layer === -1) {
      return { top, layer: -1, hp: 0, remaining: finite(slot.remaining, config.respawn, 0, config.respawn), ...location };
    }
    const layer = Number.isInteger(slot?.layer) && slot.layer >= 0 && slot.layer <= top ? slot.layer : top;
    const maxHp = ores[layer].hp;
    let hp = finite(slot?.hp,maxHp,Number.EPSILON,maxHp);
    if (migrating && slot) {
      const oldHp = quarryV2.hp[layer];
      const remaining = finite(slot.hp,oldHp,Number.EPSILON,oldHp)/oldHp;
      hp = maxHp*remaining;
      // V2 paid only on completion. Settle the already removed part at its old content once.
      const local = state.rocks[layer];
      state.stock[layer] += (1-remaining)*mineralYield(local,state.core);
      pendingDust += (1-remaining)*quarryV2.dust[layer]*layerDustMultiplier(local.dust)*globalDust;
    }
    return { top, layer, hp, remaining: 0, ...location };
  });
  state.dust += pendingDust;
  state.run.dust += pendingDust;
  state.lifetime.dust += pendingDust;
  restoreSettings(state.settings, saved.settings);
  return state;
}

// Only this adapter knows about localStorage; a platform SDK can supply another adapter.
export function localSaves(storage) {
  let unreadable = null;
  return {
    load() {
      let state = freshProgress();
      let raw = null;
      try {
        const backend = storage ?? globalThis.localStorage;
        raw = backend.getItem(key);
        if (raw !== null) {
          const saved = JSON.parse(raw);
          if (saved?.version !== state.version) {
            unreadable = raw;
            return { state, status: 'incompatible' };
          }
          state = restoreProgress(saved);
          return { state, status: 'loaded' };
        }
        const previousQuarry = JSON.parse(backend.getItem(previousKey));
        if (previousQuarry?.version === 2) return { state:restoreProgress(previousQuarry), status:'migrated' };
        const previous = JSON.parse(backend.getItem(legacyKey));
        if (previous?.version === 1) {
          restoreSettings(state.settings, previous.settings);
          return { state, status: 'legacy' };
        }
      } catch {
        unreadable = raw;
        return { state, status: 'incompatible' };
      }
      return { state, status: 'new' };
    },
    save(state) {
      try {
        const backend = storage ?? globalThis.localStorage;
        if (unreadable !== null) {
          backend.setItem(`${key}-backup`,unreadable);
          unreadable = null;
        }
        backend.setItem(key, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
  };
}
