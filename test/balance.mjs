import { amountSlots, branches, config, distribution, layerYield, ores, playerStats, prospect, quote, resourceMultiplier, respawnMs, vulnerability } from '../js/economy.mjs';
import * as field from '../js/field.mjs';
import * as economy from '../js/economy.mjs';
import { Game } from '../js/game.mjs';
import { freshProgress } from '../js/storage.mjs';

const seeds = [37,127,599];
const tick = 40;
const horizon = 12 * 60 * 60 * 1000;
const shopInterval = 1800;
const sample = values => values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
const mainUpgrades = branches.rocks.filter(({id})=>id !== 'unlock' && id !== 'dust');

function randomFrom(seed) {
  return () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296;
}

function productivity(state,index) {
  const levels = state.rocks[index];
  const yieldMultiplier = economy.mineralYield
    ? economy.mineralYield(levels,state.core)
    : resourceMultiplier(levels.yield,state.core);
  // Respawn and worksite count have sublinear effects because the operator travels
  // and chooses which active deposits to mine. Damage has breakpoints in live play.
  return yieldMultiplier * distribution(state)[index]
    * vulnerability(levels.resist) ** .68
    * (config.respawn/respawnMs(levels.respawn,state.core)) ** .37
    * (amountSlots(state)/config.startSlots) ** .50;
}

function mainProgress(state,index) {
  const offers = mainUpgrades.map(({id})=>quote(state,'rocks',id,index)).filter(Boolean);
  return offers.reduce((sum,o)=>sum+Math.min(o.level,o.max),0) / offers.reduce((sum,o)=>sum+o.max,0);
}

function investment(state,index) {
  const price = quote(state,'rocks','unlock',index).price;
  const baseline = productivity(state,index);
  const remaining = price-state.stock[index];
  const candidates = [];
  for (const {id} of mainUpgrades) {
    const offer = quote(state,'rocks',id,index);
    if (!offer?.allowed) continue;
    const rocks = [...state.rocks];
    rocks[index] = { ...rocks[index],[id]:offer.level+1 };
    const gain = productivity({ ...state,rocks },index)/baseline-1;
    const payback = gain > 0 ? offer.price/gain : Infinity;
    if (payback < remaining) candidates.push({ id,payback });
  }
  candidates.sort((a,b)=>a.payback-b.payback);
  return candidates[0];
}

function play(seed, strategy) {
  const randomShop = randomFrom(seed+932);
  let time = 0, shopAt = 0, aimAt = 0, current = -1, point = null, nextStage = 0, rift = null;
  const opening = [0], progress = [], production = [], paidBack = [], early = [], afterDiamond = ores.map(()=>0);
  let fleet = null;
  const game = new Game(freshProgress(), (type,data)=>{
    if (type === 'buy' && data.branch === 'player' && time <= 240000) early.push(time/1000);
    if (type === 'buy' && data.branch === 'drones' && data.id === 'count') fleet ??= time/1000;
    if (type === 'impact' && game.state.unlocked === ores.length-1) {
      for (const {rewards} of data.impacts) for (const reward of rewards) afterDiamond[reward.index] += reward.dust;
    }
  }, randomFrom(seed));
  const state = game.state;
  const want = (branch,id,max,index=0) => {
    const offer = quote(state,branch,id,index);
    return offer?.level < max && game.buy(branch,id,index);
  };
  function shop() {
    const index = state.unlocked;
    if (index < ores.length-1) {
      const currentOffer = quote(state,'rocks','unlock',index);
      if (currentOffer.allowed) {
        progress[index] = Math.round(mainProgress(state,index)*100);
        production[index] = Math.round(game.rates().stock[index]);
        game.buy('rocks','unlock',index);
        game.setPriority(index+1);
        opening.push(Math.round(time/1000));
        nextStage = time;
      } else if (strategy === 'invest') {
        const choice = investment(state,index);
        if (choice && game.buy('rocks',choice.id,index)) {
          (paidBack[index] ??= []).push(choice.payback);
        }
      }
    } else if (strategy === 'invest') {
      // Invest for the final three-minute observation window after opening diamond.
      const final = state.unlocked;
      const option = mainUpgrades.find(({id})=>quote(state,'rocks',id,final)?.allowed);
      if (option) game.buy('rocks',option.id,final);
    }

    if (strategy === 'invest' && state.unlocked > 0 && branches.rocks.some(({id})=>id==='dust')) {
      const old = state.rocks.findIndex((levels,ore)=>ore < state.unlocked && levels.dust < 12
        && quote(state,'rocks','dust',ore)?.allowed);
      if (old >= 0) game.buy('rocks','dust',old);
    }

    const depth = state.unlocked;
    if (state.drones.count === 0 && state.player.power >= 4
      && (depth > 0 || state.run.mined[0] >= 100)) {
      game.buy('drones','count');
      return;
    }
    if (state.drones.count && depth > 0 && randomShop() < .28) {
      if (want('drones','power',depth*2+2) || want('drones','speed',depth) || want('drones','flight',depth)) return;
      if (want('drones','count',Math.min(6,depth+1)) || want('drones','pierce',depth) || want('drones','yield',depth)) return;
    }
    if (want('player','power',Math.min(30,4+depth*3))) return;
    if (want('player','speed',Math.min(12,2+depth*2))) return;
    if (depth && want('player','pierce',Math.min(10,2+depth*2))) return;
    if (want('player','dust',Math.min(12,2+depth))) return;
    if (state.field.length > 3 && want('player','radius',Math.min(14,3+depth*2))) return;
    if (want('player','critical',Math.min(12,2+depth))) return;
    want('player','critDamage',Math.min(12,1+depth));
  }

  for (;time < horizon;time += tick) {
    if (time >= shopAt) {
      shop();
      shopAt = time + shopInterval;
      if (prospect(state).ready) rift ??= Math.round(time/1000);
      if (state.unlocked === ores.length-1 && time-nextStage >= 180000 && rift !== null) break;
    }
    const currentSlot = state.field[current];
    const position = field.sites?.[current] ?? currentSlot;
    const occupied = currentSlot?.layer >= 0 && position.x === point?.x && position.y === point?.y;
    if (!occupied && time >= aimAt) {
      let choice = -1, best = -Infinity;
      for (let index=0;index<state.field.length;index++) {
        const slot = state.field[index];
        const position = field.sites?.[index] ?? slot;
        if (slot.layer < 0 || !Number.isFinite(position.x)) continue;
        const score = slot.layer*105 - (point ? field.distance(point,position)*.67 : 0);
        if (score <= best) continue;
        best = score;
        choice = index;
      }
      if (choice >= 0) {
        current = choice;
        const position = field.sites?.[current] ?? state.field[current];
        aimAt = time + 160 + (point ? field.distance(point,position)*.43 : 85);
        point = {x:position.x,y:position.y};
      }
    }
    game.step(tick,time >= aimAt ? point : null);
  }
  const diamondDust = state.rocks.map((levels,index)=>ores[index].dust * (economy.layerDustMultiplier?.(levels.dust) ?? 1));
  return {opening,progress,production,paidBack:paidBack.map(cost=>Math.round(sample(cost))),early,fleet,rift,diamondDust,afterDiamond,completed:state.unlocked===ores.length-1&&rift!==null};
}

for (const strategy of ['save','invest']) {
  const results = seeds.map(seed=>play(seed,strategy));
  if (results.some(run=>!run.completed)) throw new Error(`Not all ${strategy} runs reached diamond and prestige`);
  const byOre = key => results[0][key].map((_,index)=>sample(results.map(run=>run[key][index])));
  const start = sample(results.map(run=>run.early[0]));
  const gaps = results.flatMap(run=>run.early.slice(1).map((value,index)=>value-run.early[index]));
  console.log(JSON.stringify({
    strategy, openingSeconds:byOre('opening'), branchPercent:byOre('progress'), orePerMinute:byOre('production'),
    paybackInOre:byOre('paidBack'), firstGlobalSeconds:start, nextGlobalMedianGapSeconds:sample(gaps),
    earlyGlobalPurchases:sample(results.map(run=>run.early.length)), droneSeconds:sample(results.map(run=>run.fleet)),
    prestigeSeconds:sample(results.map(run=>run.rift)), stoneDustAtDiamond:sample(results.map(run=>run.diamondDust[0])),
    stoneDustFirstThreeMinutesAtDiamond:sample(results.map(run=>run.afterDiamond[0])),
  }));
}

const start = freshProgress();
const startRates = (state, wallet)=>{
  const miner = playerStats(state.player,state.core);
  const hpPerSecond = miner.power*vulnerability(state.rocks[0].resist)*1000/miner.interval;
  const content = layerYield(state,0);
  const income = wallet==='dust' ? content.dust*miner.dust : content.amount;
  return income*hpPerSecond/ores[0].hp;
};
const initialPayback = [
  ['player','power','dust'], ['player','speed','dust'],
  ['rocks','resist','stone'], ['rocks','yield','stone'],
].map(([branch,id,wallet])=>{
  const upgraded = freshProgress();
  const levels = branch==='player' ? upgraded.player : upgraded.rocks[0];
  levels[id]++;
  const cost = quote(start,branch,id).price;
  const gainPerSecond = startRates(upgraded,wallet)-startRates(start,wallet);
  return {id,cost,wallet,seconds:Math.round(cost/gainPerSecond)};
});
console.log(JSON.stringify({initialPayback,conditions:'Continuous damage to stone, no critical hits or travel, next upgrade bought at level zero.'}));
