import { config, coreUpgrades, droneRoles, droneUpgrades, globalUpgrades, ores, rockUpgrades, tuning } from './balance-config.mjs';
export { config, coreUpgrades, droneRoles, droneUpgrades, globalUpgrades, ores, rockUpgrades, tuning };

export const branches = { player: globalUpgrades, rocks: rockUpgrades, drones: droneUpgrades, core: coreUpgrades };
export const coreIndex = ores.findIndex(ore => ore.id === config.coreGate);
export const emptyLevels = list => Object.fromEntries(list.map(({ id }) => [id, 0]));
export const emptySpecialties = () => Object.fromEntries(Object.keys(droneRoles).filter(id=>id !== 'universal').map(id=>[id,0]));
export const validRole = (levels,id) => id === 'universal' || (Object.hasOwn(droneRoles,id) && levels[id] > 0) ? id : 'universal';
export const canAfford = (balance, price) => balance >= price - Math.max(1e-9,price*Number.EPSILON*32);
export const amountSlots = state => Math.min(config.maxSlots, config.startSlots + state.core.slots
  + state.rocks.reduce((sum, levels) => sum + levels.slots, 0));
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mineralCaps = Object.fromEntries(rockUpgrades.map(spec=>[spec.id,spec.max]));
const mastered = ['slots','respawn','resist','chance'];
const effective = (id, level) => Math.min(level,mineralCaps[id]);

export function playerStats(levels, core) {
  const { player: p, core: c } = tuning;
  return {
    power: Math.round((config.power * p.powerGrowth ** levels.power + p.powerStep * levels.power) * (1 + c.power * core.power)),
    interval: config.attack / (1 + p.speed * levels.speed),
    pierce: Math.min(1, p.pierce * levels.pierce + c.pierce * core.pierce),
    critical: p.criticalBase + p.critical * levels.critical,
    critDamage: p.critDamageBase + p.critDamage * levels.critDamage,
    radius: config.reach + levels.radius * p.radius,
    dust: (1 + p.dust * levels.dust) * (1 + c.dust * core.dust),
  };
}

export function droneStats(levels, core) {
  const { drones: d, core: c } = tuning;
  const yieldMultiplier = 1 + d.yield * levels.yield + c.droneYield * core.drones;
  return {
    count: levels.count,
    power: Math.round(d.powerBase * d.powerGrowth ** levels.power * (1 + c.dronePower * core.drones)),
    interval: d.interval / (1 + d.speed * levels.speed + c.droneSpeed * core.drones),
    flight: d.flightBase * (1 + d.flight * levels.flight),
    pierce: Math.min(d.pierceCap, d.pierce * levels.pierce + c.dronePierce * core.drones),
    yield: yieldMultiplier, dust: yieldMultiplier,
  };
}

export function specializedStats(rig, id, rank) {
  const role = droneRoles[id];
  if (!role?.modifiers || rank <= 0) return rig;
  const values = {...rig};
  for (const [stat,[start,step]] of Object.entries(role.modifiers)) {
    const modifier = start + step * (rank-1);
    if (stat === 'pierce') values.pierce = Math.min(1,rig.pierce+modifier);
    else if (stat === 'attackSpeed') values.interval = rig.interval/modifier;
    else values[stat] = rig[stat]*modifier;
  }
  return values;
}

export function quoteSpecialty(state,id) {
  if (!Object.hasOwn(droneRoles,id) || id === 'universal') return null;
  const role = droneRoles[id], level = state.specialties[id];
  const capped = level >= role.max;
  const price = capped ? 0 : Math.round(role.base * role.growth ** level);
  const horizon = ores.findIndex(ore=>ore.id === role.depth);
  const blocked = state.unlocked < horizon ? `Пласт: ${ores[horizon].name.toLowerCase()}`
    : !state.drones.count ? 'Нужен первый дрон' : '';
  return {role,level,capped,price,blocked,allowed:!capped && !blocked && canAfford(state.dust,price)};
}

export const respawnMs = (level, core) => config.respawn / (
  (1 + tuning.rocks.respawn * effective('respawn',level)) * (1 + tuning.core.respawn * core.respawn)
);
export const vulnerability = level => 1 + tuning.rocks.resist * effective('resist',level);

export function resourceMultiplier(level, core) {
  const rank = effective('yield',level);
  const updated = 1 + tuning.rocks.yield * rank + tuning.rocks.yieldCurve * rank ** 2;
  const grandfathered = level > rank ? 1 + tuning.rocks.legacyYield * level : 1;
  return Math.max(grandfathered,updated) * (1 + tuning.core.yield * core.yield);
}

export const mastery = levels => 1 + tuning.rocks.mastery * mastered
  .reduce((sum,id)=>sum+effective(id,levels[id]),0);
export const mineralYield = (levels,core) => resourceMultiplier(levels.yield,core) * mastery(levels);
export const layerDustMultiplier = level => 1 + tuning.rocks.localDust * level + tuning.rocks.dustCurve * level ** 2;

export function layerYield(state,index) {
  const ore = ores[index], local = state.rocks[index];
  return {
    amount: ore.content * mineralYield(local,state.core),
    dust: ore.dust * layerDustMultiplier(local.dust),
  };
}

export function branchProgress(index, levels) {
  const limits = [ores[index].slots, mineralCaps.respawn, mineralCaps.resist, index ? mineralCaps.chance : 0, mineralCaps.yield];
  const ids = [...mastered,'yield'];
  return {
    current: ids.reduce((sum,id,position)=>sum+Math.min(levels[id],limits[position]),0),
    max: limits.reduce((sum,limit)=>sum+limit,0),
  };
}

function weightFor(index, level) {
  return ores[index].weight * (1 + (index ? tuning.rocks.chance * effective('chance',level) : 0));
}

export function distribution(state, overrideIndex = -1, overrideLevel = 0) {
  const weights = ores.slice(0, state.unlocked + 1).map((_, index) =>
    weightFor(index, index === overrideIndex ? overrideLevel : state.rocks[index].chance));
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!state.unlocked) return [1];
  const share = tuning.rocks.newestShare;
  return weights.map((weight,index) => (1-share) * weight / total + (index === state.unlocked ? share : 0));
}

export function rollOre(probabilities, roll) {
  for (let index = 0; index < probabilities.length - 1; index++) {
    if (roll < probabilities[index]) return index;
    roll -= probabilities[index];
  }
  return probabilities.length - 1;
}

export function refill(top) {
  return { top, layer: top, hp: ores[top].hp, remaining: 0 };
}

export function prospect(state) {
  const r = tuning.rift;
  const gold = state.run.mined[coreIndex];
  const ready = state.unlocked >= coreIndex && gold >= config.coreLayers;
  const reward = ready ? r.base + Math.floor(gold / r.goldPerCore) + Math.floor(Math.sqrt(state.run.dust / r.dustPerCore))
    + r.perDepth * (state.unlocked - coreIndex) + state.run.mined.slice(coreIndex + 1)
      .reduce((bonus, amount, index) => bonus + Math.floor(amount / (r.deeperPerCore - r.depthDiscount * index)), 0) : 0;
  return { gold, target: config.coreLayers, ready, reward };
}

export function quote(state, branch, id, index = 0) {
  const spec = branches[branch]?.find(upgrade => upgrade.id === id);
  if (!spec || (branch === 'rocks' && !ores[index])) return null;
  const ore = ores[index];
  let levels = state[branch], currency = 'dust', max = spec.max, base = spec.base;
  let blocked = '';
  if (branch === 'rocks') {
    levels = state.rocks[index];
    currency = ore.id;
    if (index > state.unlocked) blocked = 'Пласт ещё не открыт';
    if (id === 'slots') max = ore.slots;
    if (id === 'chance' && index === 0) max = 0;
    if (id === 'unlock') {
      max = Number(Boolean(ores[index + 1]));
      base = ore.unlock;
    } else base = Math.round(base * (1 + tuning.rocks.pricePerDepth * index));
  }
  if (branch === 'core') currency = 'cores';
  if (branch === 'drones' && id !== 'count' && !levels.count) blocked = 'Нужен первый дрон';
  if (id === 'slots' && amountSlots(state) >= config.maxSlots) blocked = 'Достигнут предел карьера';
  const level = levels[id];
  if (!max) return null;
  const capped = level >= max || (id === 'pierce' && (
    (branch === 'player' && playerStats(levels,state.core).pierce >= 1)
    || (branch === 'drones' && droneStats(levels,state.core).pierce >= tuning.drones.pierceCap)
  ));
  const price = capped ? 0 : Math.round(base * (spec.growth ?? 1) ** level);
  const balance = branch === 'rocks' ? state.stock[index] : state[currency];
  return { spec, level, max, price, currency, capped, blocked, allowed: !capped && !blocked && canAfford(balance,price) };
}
