import {
  amountSlots, clamp, config, distribution, droneRoles, droneStats, layerYield, ores, playerStats, prospect, quote,
  quoteSpecialty, refill, respawnMs, rollOre, specializedStats, validRole, vulnerability,
} from './economy.mjs';
import { distance, findRockPosition, inside, isDeposit, isRockPosition, rocksOverlap, spawnRetry } from './field.mjs';
import { freshProgress } from './storage.mjs';

// Raw damage is consumed before transferring its remainder to the next layer.
// Each layer applies its own resistance, so a vulnerability bonus cannot leak down the stack.
export function damageStack(slot, attack, pierce, resistance) {
  let remaining = attack;
  let damage = 0;
  const broken = [];
  const hits = [];
  while (slot.layer >= 0 && remaining > 0) {
    const index = slot.layer;
    const factor = resistance[index];
    const before = slot.hp;
    slot.hp = Math.max(0,before-remaining*factor);
    const applied = before-slot.hp;
    if (!applied) break;
    hits.push({index,applied});
    damage += applied;
    if (slot.hp > 0) break;
    broken.push(index);
    slot.layer--;
    slot.hp = slot.layer >= 0 ? ores[slot.layer].hp : 0;
    remaining = Math.max(0, remaining - applied / factor) * pierce;
  }
  return { damage, broken, hits };
}

export class Game {
  constructor(state, emit = () => {}, random = Math.random) {
    this.state = state;
    this.emit = emit;
    this.random = random;
    this.setProjection(1,1,1);
    this.resetLocalClock();
    this.restorePositions();
    this.refresh();
  }

  resetLocalClock() {
    this.time = 0;
    this.aircraft = [];
    this.nextSwing = 0;
    this.planAt = 0;
    this.history = [];
  }

  refresh() {
    this.player = playerStats(this.state.player, this.state.core);
    this.rig = droneStats(this.state.drones, this.state.core);
    this.probabilities = distribution(this.state);
    this.resistance = this.state.rocks.map(levels => vulnerability(levels.resist));
    this.layerYields = ores.map((_,index)=>layerYield(this.state,index));
    const field = this.state.field;
    while (field.length < amountSlots(this.state)) {
      const location = findRockPosition(field.filter(isDeposit),this.random);
      field.push(location ? { ...this.newDeposit(), ...location } : { ...this.newDeposit(), remaining: spawnRetry });
    }
    while (this.aircraft.length < this.rig.count) {
      const id = this.aircraft.length;
      this.aircraft.push({
        id, x:config.droneStart.x-(id%5)*46, y:config.droneStart.y-Math.floor(id/5)*32,
        target:-1, orbit:0, wing:0, fireAt:this.time+id*40, angle:-Math.PI/2, fired:-Infinity,
      });
    }
    this.refreshCrew();
  }

  refreshCrew() {
    const { state } = this;
    state.crew = Array.from({length:this.rig.count},(_,id)=>validRole(state.specialties,state.crew[id]));
    const stats = Object.fromEntries(Object.keys(droneRoles).map(id=>[id,specializedStats(this.rig,id,state.specialties[id] ?? 0)]));
    for (const drone of this.aircraft) {
      drone.role = state.crew[drone.id];
      drone.stats = stats[drone.role];
    }
    this.planAt = 0;
  }

  newDeposit() { return refill(rollOre(this.probabilities, this.random())); }

  restorePositions() {
    const accepted = [];
    for (const slot of this.state.field) {
      if (slot.layer < 0) continue;
      if (!isRockPosition(slot) || accepted.some(other=>rocksOverlap(other,slot))) {
        delete slot.x;
        delete slot.y;
        const location = findRockPosition(accepted,this.random);
        if (location) Object.assign(slot,location);
      }
      if (isDeposit(slot)) accepted.push(slot);
    }
  }

  setProjection(x, y, unit) {
    this.projection = {x,y,unit};
  }

  get screenRadius() { return this.player.radius*this.projection.unit; }

  screenDistance(a,b) {
    const {x,y} = this.projection;
    return Math.hypot((a.x-b.x)*x,(a.y-b.y)*y);
  }

  nearby(point) {
    if (!inside(point)) return [];
    const result = [];
    for (let index = 0; index < this.state.field.length; index++) {
      const site = this.state.field[index];
      if (isDeposit(site) && this.screenDistance(point,site) <= this.screenRadius) result.push(index);
    }
    return result;
  }

  step(delta, aim = null) {
    this.time += delta;
    const field = this.state.field;
    const reserved = aim && (position=>distance(aim,position) <= 69
      || this.screenDistance(aim,position) <= this.screenRadius+9*this.projection.unit);
    for (let index = 0; index < field.length; index++) {
      const slot = field[index];
      if (isDeposit(slot)) continue;
      slot.remaining = Math.max(0, slot.remaining - delta);
      if (slot.remaining > 0) continue;
      const location = findRockPosition(field.filter(isDeposit),this.random,reserved,slot.layer < 0 ? slot : null);
      if (!location) {
        slot.remaining = spawnRetry;
        continue;
      }
      field[index] = { ...(slot.layer < 0 ? this.newDeposit() : slot), ...location, remaining: 0 };
      this.emit('spawn', { index });
    }
    if (aim && this.time >= this.nextSwing) {
      const targets = this.nearby(aim);
      if (targets.length) {
        this.nextSwing = this.time + this.player.interval;
        const critical = this.random() < this.player.critical;
        this.attack(targets, this.player.power * (critical ? this.player.critDamage : 1), this.player.pierce, { point: aim, critical });
      }
    }
    if (this.aircraft.length) this.fly(delta);
  }

  attack(targets, power, pierce, source = {}) {
    const impacts = [];
    const rig = source.drone === undefined ? null : this.aircraft[source.drone]?.stats ?? this.rig;
    for (const index of targets) {
      const slot = this.state.field[index];
      if (!isDeposit(slot)) continue;
      const layer = slot.layer;
      const point = { x:slot.x,y:slot.y };
      const result = damageStack(slot, power, pierce, this.resistance);
      if (!result.hits.length) continue;
      if (slot.layer < 0) slot.remaining = respawnMs(this.state.rocks[slot.top].respawn, this.state.core);
      for (const ore of result.broken) {
        this.state.run.mined[ore]++;
        this.state.lifetime.mined[ore]++;
      }
      const rewards = result.hits.map(({index:ore,applied})=>this.reward(ore,applied,rig));
      impacts.push({ ...result, layer, rewards, index, point, exhausted:slot.layer < 0 });
    }
    if (impacts.length) {
      this.state.lifetime.strikes++;
      this.emit('impact', { ...source, impacts });
    }
    return impacts;
  }

  reward(index, applied, rig) {
    const { state } = this;
    const portion = applied/ores[index].hp;
    const content = this.layerYields[index];
    const amount = content.amount*portion*(rig?.yield ?? 1);
    const dust = content.dust*portion*this.player.dust*(rig?.dust ?? 1);
    state.stock[index] += amount;
    state.dust += dust;
    state.run.dust += dust;
    state.lifetime.dust += dust;
    const second = Math.floor(this.time / 1000);
    if (this.history.at(-1)?.second !== second) {
      this.history.push({ second, dust: 0, stock: ores.map(() => 0) });
      while (this.history[0].second < second - config.rateWindow / 1000) this.history.shift();
    }
    const bin = this.history.at(-1);
    bin.dust += dust;
    bin.stock[index] += amount;
    return { index, amount, dust };
  }

  rates() {
    const first = Math.floor((this.time - config.rateWindow) / 1000);
    const factor = 60000 / config.rateWindow;
    const totals = { dust: 0, stock: ores.map(() => 0) };
    for (const bin of this.history) {
      if (bin.second <= first) continue;
      totals.dust += bin.dust * factor;
      bin.stock.forEach((amount, index) => { totals.stock[index] += amount * factor; });
    }
    return totals;
  }

  planRoutes() {
    const field = this.state.field;
    const available = field.flatMap((slot,index)=>isDeposit(slot) ? [{x:slot.x,y:slot.y,index}] : []);
    const claimed = new Uint8Array(field.length);
    for (const drone of this.aircraft) {
      const priority = this.state.priority;
      let nearest = null, best = Infinity;
      for (const site of available) {
        const layer = field[site.index].layer;
        const roleBias = drone.role === 'striker' || drone.role === 'borer' ? -layer*13 : 0;
        // The large claim penalty distributes craft before any group shares a target.
        const score = claimed[site.index]*4200 + (priority >= 0 && layer !== priority ? 1600 : 0)
          + distance(drone,site) + roleBias - (drone.target === site.index ? 40 : 0);
        if (score >= best) continue;
        nearest = site;
        best = score;
      }
      drone.target = nearest?.index ?? -1;
      if (nearest) drone.orbit = claimed[nearest.index]++;
    }
    for (const drone of this.aircraft) {
      drone.wing = claimed[drone.target] ?? 0;
    }
  }

  steer(drone,x,y,delta) {
    let avoidX = 0, avoidY = 0;
    for (const other of this.aircraft) {
      if (other === drone) continue;
      const dx = drone.x-other.x, dy = drone.y-other.y;
      const separation = (dx/42)**2+(dy/27)**2;
      if (separation >= 1) continue;
      const push = (1-Math.sqrt(separation))*.51;
      avoidX += (dx || (drone.id<other.id ? -1 : 1))*push;
      avoidY += dy*push;
    }
    const fraction = Math.min(1,drone.stats.flight*delta/1000/Math.hypot(x,y));
    drone.x = clamp(drone.x+(x+avoidX)*fraction,12,config.fieldWidth-12);
    drone.y = clamp(drone.y+(y+avoidY)*fraction,12,config.fieldHeight-12);
    drone.angle = Math.atan2(y,x);
  }

  fly(delta) {
    if (this.time >= this.planAt) {
      this.planAt = this.time + 290;
      this.planRoutes();
    }
    for (const drone of this.aircraft) {
      const site = this.state.field[drone.target];
      if (!isDeposit(site)) continue;
      const ring = Math.floor(drone.orbit/7);
      const inRing = Math.max(1,Math.min(7,drone.wing-ring*7));
      const angle = drone.target*2.4 + (drone.orbit%7)*Math.PI*2/inRing + ring*.77;
      const radius = 37 + ring*28;
      const x = clamp(site.x+Math.cos(angle)*radius,22,config.fieldWidth-22)-drone.x;
      const y = clamp(site.y+Math.sin(angle)*radius*.83-17,20,config.fieldHeight-20)-drone.y;
      const gap = Math.hypot(x, y);
      if (gap > 5) this.steer(drone,x,y,delta);
      if (gap > 19 || this.time < drone.fireAt) continue;
      drone.fireAt = this.time + drone.stats.interval;
      drone.fired = this.time;
      drone.beamTarget = {x:site.x,y:site.y};
      this.attack([drone.target],drone.stats.power,drone.stats.pierce,{drone:drone.id});
    }
  }

  setPriority(index) {
    if (!Number.isInteger(index) || index < -1 || index > this.state.unlocked || index === this.state.priority) return false;
    this.state.priority = index;
    this.planAt = 0;
    this.emit('priority', { index });
    return true;
  }

  trainSpecialty(id) {
    const offer = quoteSpecialty(this.state,id);
    if (!offer?.allowed) return false;
    this.state.dust = Math.max(0,this.state.dust-offer.price);
    this.state.specialties[id]++;
    this.refreshCrew();
    this.emit('specialty',{id,level:this.state.specialties[id]});
    return true;
  }

  transferDrone(from,to) {
    const { crew,specialties } = this.state;
    if (from === to || validRole(specialties,to) !== to) return false;
    const index = crew.lastIndexOf(from);
    if (index < 0) return false;
    crew[index] = to;
    this.refreshCrew();
    this.emit('crew',{from,to});
    return true;
  }

  buy(branch, id, index = 0) {
    const offer = quote(this.state, branch, id, index);
    if (!offer?.allowed) return false;
    const oreLevel = branch === 'rocks' ? this.state.rocks[index].respawn : 0;
    const oldDelay = id === 'respawn' ? respawnMs(oreLevel,this.state.core) : 0;
    if (branch === 'rocks') {
      this.state.stock[index] = Math.max(0,this.state.stock[index]-offer.price);
      this.state.rocks[index][id]++;
      if (id === 'unlock') this.state.unlocked = index + 1;
    } else {
      this.state[offer.currency] = Math.max(0,this.state[offer.currency]-offer.price);
      this.state[branch][id]++;
    }
    if (id === 'respawn') {
      const newDelay = respawnMs(oreLevel + Number(branch === 'rocks'),this.state.core);
      for (const slot of this.state.field) {
        if (slot.layer < 0 && (branch === 'core' || slot.top === index)) slot.remaining *= newDelay / oldDelay;
      }
    }
    this.refresh();
    this.emit(id === 'unlock' ? 'unlock' : 'buy', { branch, id, index, name: offer.spec.name });
    return true;
  }

  rift() {
    const status = prospect(this.state);
    if (!status.ready) return false;
    const { state } = this;
    state.lifetime.rifts++;
    state.lifetime.cores += status.reward;
    this.state = { ...freshProgress(), settings: state.settings, cores: state.cores + status.reward,
      core: state.core, lifetime: state.lifetime };
    this.resetLocalClock();
    this.restorePositions();
    this.refresh();
    this.emit('rift', status);
    return true;
  }

  reset() {
    this.state = { ...freshProgress(), settings: this.state.settings };
    this.resetLocalClock();
    this.restorePositions();
    this.refresh();
    this.emit('reset', {});
  }
}
