import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../js/game.mjs';
import {
  branchProgress, config, coreIndex, distribution, droneRoles, layerDustMultiplier, layerYield, ores, prospect,
  quote, quoteSpecialty, refill, respawnMs, rollOre, vulnerability,
} from '../js/economy.mjs';
import { quarryV2 } from '../js/balance-config.mjs';
import { distance, isDeposit, isRockPosition, rocksOverlap, spawnRetry } from '../js/field.mjs';
import { freshProgress, localSaves } from '../js/storage.mjs';

function copperField() {
  const state = freshProgress();
  state.unlocked = 3;
  state.field[0] = refill(3);
  return state;
}

function near(actual,expected) {
  assert.ok(Math.abs(actual-expected) < Math.max(1e-8,Math.abs(expected)*1e-11),`${actual} != ${expected}`);
}

const stackHP = top => ores.slice(0,top+1).reduce((sum,ore)=>sum+ore.hp,0);

test('one continuous hover pays for each strike, and a fresh stone takes 25 regular hits', () => {
  const game = new Game(freshProgress(),undefined,()=>.9);
  const {x,y} = game.state.field[0];
  game.step(1,{x,y});
  near(game.state.stock[0],.4);
  near(game.state.dust,.24);
  assert.equal(game.state.run.mined[0],0);
  for (let swing=1;swing<25;swing++) game.step(config.attack,{x,y});
  assert.equal(game.state.lifetime.strikes,25);
  near(game.state.stock[0],10);
  near(game.state.dust,6);
  assert.equal(game.state.run.mined[0],1);
  assert.equal(game.state.field[0].layer,-1);
  assert.equal(game.state.field[1].hp,ores[0].hp);
});

test('penetration pays each layer for its removed HP and never rewards unused damage', () => {
  const state = copperField();
  const game = new Game(state);
  const original = {x:state.field[0].x,y:state.field[0].y};
  const {hp:copper,content} = ores[3];
  const sand = ores[2].hp, clay = ores[1].hp;
  const first = game.attack([0],copper+sand+clay/2,1)[0];
  assert.deepEqual(first.broken,[3,2]);
  assert.equal(state.field[0].layer,1);
  assert.equal(state.field[0].hp,clay/2);
  assert.deepEqual(state.stock.slice(0,4),[0,ores[1].content/2,ores[2].content,content]);
  near(state.dust,ores[1].dust/2+ores[2].dust+ores[3].dust);
  assert.deepEqual({x:state.field[0].x,y:state.field[0].y},original);
  assert.equal(state.field[0].remaining,0);

  Object.assign(state.field[0],refill(3));
  const full = game.attack([0],stackHP(3)*2,1)[0];
  assert.deepEqual(full.broken,[3,2,1,0]);
  assert.equal(state.field[0].layer,-1);
  assert.equal(state.field[0].remaining,config.respawn);
  assert.deepEqual(state.stock.slice(0,4),[ores[0].content,ores[1].content*1.5,ores[2].content*2,content*2]);
  near(state.dust,ores[0].dust+ores[1].dust*1.5+ores[2].dust*2+ores[3].dust*2);
  assert.equal(game.attack([0],550,1).length,0);
  assert.equal(state.field[1].hp,ores[0].hp);

  Object.assign(state.field[0],refill(3));
  assert.deepEqual(game.attack([0],copper+sand,.5)[0].broken,[3]);
  assert.equal(state.field[0].hp,sand/2);
});

test('all nine layer contents accrue exactly and only real depletion increments the journal', () => {
  const state = freshProgress();
  state.unlocked = ores.length-1;
  state.field[0] = refill(state.unlocked);
  const game = new Game(state);
  for (let index=ores.length-1;index>=0;index--) {
    const ore = ores[index];
    game.attack([0],ore.hp/3,0);
    near(state.stock[index],ore.content/3);
    assert.equal(state.run.mined[index],0);
    game.attack([0],ore.hp*2,0);
    near(state.stock[index],ore.content);
    assert.equal(state.run.mined[index],1);
  }
  near(state.dust,ores.reduce((sum,ore)=>sum+ore.dust,0));
});

test('critical hits pay the extra damage but do not add a separate bounty', () => {
  const game = new Game(freshProgress(),undefined,()=>0);
  const {x,y} = game.state.field[0];
  game.step(1,{x,y});
  const critical = game.player.power*game.player.critDamage;
  near(game.state.field[0].hp,ores[0].hp-critical);
  near(game.state.stock[0],ores[0].content*critical/ores[0].hp);
  assert.equal(game.state.run.mined[0],0);
});

test('a late pickaxe can still break an old stone in one attack', () => {
  const state = freshProgress();
  state.player.power = 30;
  const game = new Game(state,undefined,()=>.9);
  const {x,y} = state.field[0];
  game.step(1,{x,y});
  assert.equal(state.field[0].layer,-1);
  near(state.stock[0],ores[0].content);
});

test('screen projection uses the same circular boundary at desktop and mobile ratios', () => {
  const game = new Game(freshProgress());
  const rock = game.state.field[0];
  for (const [sx,sy,unit] of [[1.04,1.08,1.04],[.36,.91,.44],[1.33,.68,.68]]) {
    game.setProjection(sx,sy,unit);
    const radius = game.screenRadius;
    for (const [ax,ay] of [[1,0],[0,1],[Math.SQRT1_2,Math.SQRT1_2]]) {
      const position = factor=>({x:rock.x+ax*factor*radius/sx,y:rock.y+ay*factor*radius/sy});
      assert.ok(game.nearby(position(.998)).includes(0));
      assert.ok(!game.nearby(position(1.002)).includes(0));
    }
  }
});

test('resistance only modifies the exposed layer', () => {
  const state = copperField();
  state.rocks[3].resist = 1;
  const game = new Game(state);
  game.attack([0],ores[3].hp,1);
  assert.equal(state.field[0].layer,2);
  near(state.field[0].hp,ores[2].hp-(ores[3].hp-ores[3].hp/vulnerability(1)));
  near(state.stock[3],layerYield(state,3).amount);
  assert.ok(state.stock[2]>0 && state.stock[2]<ores[2].content);
});

test('independent respawn timers use the original top layer and reroll only at complete depletion', () => {
  const state = copperField();
  state.rocks[3].respawn = 4;
  const game = new Game(state,undefined,()=>0);
  const {x,y} = state.field[0];
  game.attack([0],ores[3].hp,0);
  assert.equal(state.field[0].layer,2);
  assert.equal(state.field[0].remaining,0);
  assert.deepEqual([state.field[0].x,state.field[0].y],[x,y]);
  game.attack([0],stackHP(2),1);
  game.step(200);
  game.attack([1],ores[0].hp,0);
  const fast = respawnMs(4,state.core);
  assert.ok(Math.abs(state.field[0].remaining - (fast-200)) < .000001);
  assert.equal(state.field[1].remaining,config.respawn);
  state.stock[3] = 1000;
  assert.ok(game.buy('rocks','respawn',3));
  assert.ok(state.field[0].remaining < fast-200);
  assert.equal(state.field[1].remaining,config.respawn);
  game.step(fast);
  assert.equal(state.field[0].layer,0);
  assert.ok(distance(state.field[0],{x,y})>=70);
  assert.equal(state.field[1].layer,-1);
  game.step(config.respawn);
  assert.equal(state.field[1].layer,0);
});

test('a stationary hand does not reroll deposits underneath the cursor', () => {
  const state = freshProgress();
  const game = new Game(state,undefined,()=>.8);
  const {x,y} = state.field[0];
  const point = {x,y};
  game.attack([0],ores[0].hp,0);
  game.step(config.respawn-1,point);
  assert.equal(state.field[0].layer,-1);
  game.step(1,point);
  assert.ok(isDeposit(state.field[0]));
  assert.equal(game.nearby(point).length,0);
  const dust = state.dust;
  for (let time=0;time<18000;time+=40) game.step(40,point);
  assert.equal(state.dust,dust);
});

test('when placement cannot fit, the exhausted slot retries without adding a duplicate', () => {
  const state = freshProgress();
  const game = new Game(state,undefined,()=>.63);
  game.attack([0],ores[0].hp,0);
  const old = state.field[0];
  const point = {x:old.x,y:old.y};
  game.player.radius = config.fieldWidth*2;
  game.nextSwing = Infinity;
  game.step(config.respawn,point);
  assert.equal(state.field[0],old);
  assert.equal(old.layer,-1);
  assert.equal(old.remaining,spawnRetry);
  game.step(spawnRetry);
  assert.ok(isDeposit(state.field[0]));
  assert.notEqual(state.field[0],old);
  assert.equal(state.field.length,config.startSlots);
});

test('top layer weights normalize and a closed ore never rolls', () => {
  const state = copperField();
  const before = distribution(state);
  assert.equal(before.length,4);
  assert.ok(Math.abs(before.reduce((sum,value)=>sum+value,0)-1)<1e-12);
  assert.equal(rollOre(before,0),0);
  assert.equal(rollOre(before,1-1e-12),3);
  const counts = before.map(()=>0);
  for (let draw=0;draw<20000;draw++) counts[rollOre(before,(draw+.5)/20000)]++;
  counts.forEach((value,index)=>assert.ok(Math.abs(value/20000-before[index]) < .0001));
  state.rocks[3].chance = 3;
  const increased = distribution(state);
  assert.ok(increased[3]>before[3]);
  assert.ok(increased[0]<before[0]);
});

test('purchases use the correct wallets and the absolute cap is 30 slots', () => {
  const state = freshProgress();
  const game = new Game(state);
  state.dust = quote(state,'player','power').price+.1275;
  state.stock[0] = ores[0].unlock+10.431;
  assert.ok(game.buy('player','power'));
  near(state.dust,.1275);
  assert.equal(game.player.power,4);
  assert.ok(game.buy('rocks','slots',0));
  near(state.stock[0],ores[0].unlock+3.431);
  assert.equal(state.field.length,4);
  // Opening still needs only the price, even though no other mineral upgrades were bought.
  assert.ok(game.buy('rocks','unlock',0));
  assert.equal(state.unlocked,1);
  near(state.stock[0],3.431);
  assert.equal(game.buy('rocks','slots',2),false);
  assert.equal(game.buy('drones','speed'),false);

  state.unlocked = ores.length-1;
  state.cores = 1e6;
  state.stock.fill(1e6);
  for (const [index] of ores.entries()) while (game.buy('rocks','slots',index)) {}
  while (game.buy('core','slots')) {}
  assert.equal(state.field.length,config.maxSlots);
  assert.ok(!quote(state,'core','slots').allowed);
});

test('a full quarry reaches 30 non-overlapping locations across seeds and can relocate deposits', () => {
  for (let seed=1;seed<=60;seed++) {
    let value = seed;
    const random = ()=>(value=(Math.imul(value,1664525)+1013904223)>>>0)/4294967296;
    const state = freshProgress();
    state.unlocked = ores.length-1;
    state.core.slots = 8;
    state.rocks.forEach((levels,index)=>{ levels.slots = ores[index].slots; });
    const game = new Game(state,undefined,random);
    for (let step=0;step<600;step++) game.step(50);
    const occupied = state.field.filter(isDeposit);
    assert.equal(occupied.length,config.maxSlots);
    occupied.forEach((point,index)=>{
      assert.ok(isRockPosition(point));
      assert.ok(occupied.slice(0,index).every(other=>!rocksOverlap(point,other)));
    });
    const previous = {...state.field[0]};
    game.attack([0],1e6,1);
    for (let step=0;step<180;step++) game.step(50);
    if (isDeposit(state.field[0])) {
      assert.ok(distance(previous,state.field[0])>=70);
      assert.ok(state.field.slice(1).every(other=>!isDeposit(other)||!rocksOverlap(state.field[0],other)));
    }
  }
});

test('mineral dust upgrades combine per layer, through penetration, with drone and core boosts', () => {
  const state = copperField();
  state.rocks[0].dust = 7;
  state.rocks[3].dust = 2;
  state.player.dust = 3;
  state.core.dust = 2;
  state.core.drones = 2;
  state.drones.count = 1;
  state.drones.yield = 3;
  const game = new Game(state);
  const unrounded = [0,1,2,3].reduce((sum,index)=>sum+ores[index].dust*layerDustMultiplier(state.rocks[index].dust),0);
  const hand = game.attack([0],stackHP(3),1)[0].rewards;
  assert.equal(hand.length,4);
  near(state.dust,unrounded*game.player.dust);
  Object.assign(state.field[0],refill(3));
  const drone = game.attack([0],stackHP(3),1,{drone:0})[0].rewards;
  assert.equal(drone.length,4);
  near(state.dust,unrounded*game.player.dust*(1+game.rig.dust));
  assert.equal(state.run.mined[0],2);
  const before = branchProgress(0,state.rocks[0]);
  state.stock[0] = 1000;
  assert.ok(game.buy('rocks','dust',0));
  assert.equal(state.rocks[0].dust,8);
  assert.deepEqual(branchProgress(0,state.rocks[0]),before);
});

test('drones distribute, take a priority target and mine another layer when it is absent', () => {
  const state = copperField();
  state.drones.count = 2;
  state.drones.power = 12;
  const hits = [];
  const game = new Game(state,(type,data)=>{ if (type==='impact') hits.push(data); },()=>0);
  assert.ok(game.setPriority(3));
  game.step(16);
  assert.ok(game.aircraft.some(drone=>drone.target===0));
  assert.equal(new Set(game.aircraft.map(drone=>drone.target)).size,2);
  for (let time=0;time<32000;time+=25) game.step(25);
  assert.ok(state.stock[3]>=1);
  assert.ok(state.stock[0]>=1);
  assert.ok(hits.every(hit=>hit.drone!==undefined));
  assert.ok(new Set(hits.flatMap(hit=>hit.impacts.map(impact=>impact.index))).size>1);
});

test('20 drones spread over available targets, specialize and transfer without a second payment', () => {
  const state = freshProgress();
  const game = new Game(state,undefined,()=>.7);
  state.dust = 1e9;
  assert.equal(game.trainSpecialty('striker'),false);
  assert.equal(game.transferDrone('universal','collector'),false);
  const prices = [];
  for (let i=0;i<20;i++) {
    const price = quote(state,'drones','count').price;
    prices.push(price);
    assert.ok(game.buy('drones','count'));
  }
  assert.ok(prices.slice(1).every((price,i)=>price>prices[i]));
  assert.equal(game.buy('drones','count'),false);
  assert.equal(game.aircraft.length,20);
  assert.ok(game.aircraft.every(drone=>drone.role==='universal'));
  state.unlocked = ores.length-1;
  state.core.slots = 8;
  state.rocks.forEach((levels,i)=>{levels.slots=ores[i].slots;});
  game.refresh();
  game.planRoutes();
  assert.equal(new Set(game.aircraft.map(drone=>drone.target)).size,20);
  for (const role of Object.keys(droneRoles).filter(id=>id!=='universal')) {
    const before = state.dust, price = quoteSpecialty(state,role).price;
    assert.ok(game.trainSpecialty(role));
    near(state.dust,before-price);
    assert.ok(game.transferDrone('universal',role));
    assert.ok(game.aircraft.some(drone=>drone.role===role));
    near(state.dust,before-price);
  }
  const byRole = id=>game.aircraft.find(drone=>drone.role===id).stats;
  assert.ok(byRole('striker').power>game.rig.power);
  assert.ok(byRole('runner').interval<game.rig.interval && byRole('runner').flight>game.rig.flight);
  assert.ok(byRole('borer').pierce>game.rig.pierce);
  assert.ok(byRole('collector').yield>game.rig.yield && byRole('collector').dust<game.rig.dust);
  assert.ok(byRole('duster').dust>game.rig.dust && byRole('duster').yield<game.rig.yield);
  const gain = role => {
    const drone = game.aircraft.find(entry=>entry.role===role);
    const site = state.field[0];
    Object.assign(site,refill(0));
    return game.attack([0],3,0,{drone:drone.id})[0].rewards[0];
  };
  const collector = gain('collector'), duster = gain('duster');
  assert.ok(collector.amount>duster.amount && duster.dust>collector.dust);
  const before = byRole('striker').power;
  assert.ok(game.trainSpecialty('striker'));
  assert.ok(byRole('striker').power>before);
  assert.ok(game.transferDrone('striker','runner'));
  assert.equal(state.crew.filter(id=>id==='runner').length,2);
  assert.equal(state.crew.length,20);
  const dust = state.dust;
  for (let time=0;time<10000;time+=40) game.step(40);
  assert.ok(state.dust>dust);
  assert.ok(game.aircraft.every(drone=>Number.isFinite(drone.x)&&Number.isFinite(drone.y)));
});

test('rift is gated, grants cores once and resets ordinary progress only', () => {
  const state = freshProgress();
  const game = new Game(state);
  assert.equal(game.rift(),false);
  state.unlocked = coreIndex;
  state.run.mined[coreIndex] = config.coreLayers;
  state.run.dust = 62000;
  state.lifetime.mined[coreIndex] = config.coreLayers;
  state.cores = 7;
  state.core.slots = 2;
  state.core.power = 2;
  state.dust = 1650;
  state.drones.count = 2;
  state.specialties.striker = 2;
  state.crew = ['striker','universal'];
  state.player.power = 8;
  state.rocks[0].slots = 5;
  state.stock.fill(26);
  game.refresh();
  const { reward } = prospect(state);
  assert.ok(game.rift());
  const next = game.state;
  assert.equal(next.cores,7+reward);
  assert.equal(next.core.power,2);
  assert.equal(next.dust,0);
  assert.equal(next.unlocked,0);
  assert.equal(next.drones.count,0);
  assert.equal(next.specialties.striker,0);
  assert.deepEqual(next.crew,[]);
  assert.equal(next.rocks[0].slots,0);
  assert.equal(next.field.length,5);
  assert.ok(next.stock.every(amount=>amount===0));
  assert.equal(next.lifetime.mined[coreIndex],config.coreLayers);
  assert.equal(next.lifetime.rifts,1);
  assert.equal(game.rift(),false);
});

test('storage preserves deposits, levels and settings, and reads only settings from v1', () => {
  const old = JSON.stringify({ version:1,coins:7,settings:{volume:28,muted:true,reduced:true} });
  const map = new Map([['deep-mining-expedition-v1',old]]);
  const adapter = localSaves({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)});
  assert.equal(adapter.load().status,'legacy');
  assert.equal(adapter.load().state.dust,0);
  assert.equal(adapter.load().state.settings.volume,28);
  assert.equal(adapter.load().state.settings.particles,false);
  const state = copperField();
  state.player.power = 4;
  state.dust = 123.45875;
  state.stock[2] = .014;
  state.drones.count = 3;
  state.specialties.striker = 2;
  state.crew = ['striker','universal','striker'];
  state.priority = 2;
  state.field[0] = { top:3,layer:2,hp:18.75,remaining:0 };
  state.field[1] = { top:0,layer:-1,hp:0,remaining:1660 };
  state.rocks[0].yield = 11;
  state.settings.shake = false;
  assert.ok(adapter.save(state));
  const loaded = adapter.load();
  assert.equal(loaded.status,'loaded');
  assert.deepEqual(loaded.state.field,state.field);
  assert.equal(loaded.state.player.power,4);
  assert.equal(loaded.state.rocks[0].yield,11);
  assert.equal(loaded.state.rocks[0].dust,0);
  assert.equal(loaded.state.dust,123.45875);
  assert.equal(loaded.state.stock[2],.014);
  assert.deepEqual(loaded.state.crew,state.crew);
  assert.equal(loaded.state.priority,2);
  assert.equal(loaded.state.settings.shake,false);
  assert.equal(map.get('deep-mining-expedition-v1'),old);
  const migrated = new Game(loaded.state);
  assert.ok(isDeposit(migrated.state.field[0]));
  assert.equal(migrated.state.field[0].hp,18.75);
  assert.equal(migrated.state.field[1].remaining,1660);
  assert.ok(adapter.save(migrated.state));
  assert.deepEqual(new Game(adapter.load().state).state.field,migrated.state.field);
  map.set('deep-mining-quarry-v3','{wrong');
  assert.equal(adapter.load().status,'incompatible');
  assert.equal(adapter.load().state.field.length,3);
  assert.ok(adapter.save(freshProgress()));
  assert.equal(map.get('deep-mining-quarry-v3-backup'),'{wrong');
});

test('v2 is copied without overwriting it, rescales HP and credits previously unpaid progress once', () => {
  const old = freshProgress();
  old.version = 2;
  old.unlocked = 3;
  old.stock[2] = 19;
  old.dust = 24;
  old.fraction = {dust:.18,stock:ores.map((_,index)=>index===2?.32:0)};
  old.field[0] = { top:3,layer:2,hp:quarryV2.hp[2]/2,x:345,y:235,remaining:0 };
  old.field[1] = { top:1,layer:-1,hp:0,remaining:640 };
  old.field[2] = { ...old.field[2],hp:quarryV2.hp[0] };
  old.drones.count = 8;
  const previous = JSON.stringify(old);
  const map = new Map([['deep-mining-quarry-v2',previous]]);
  const adapter = localSaves({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)});
  const migrated = adapter.load();
  assert.equal(migrated.status,'migrated');
  const state = migrated.state;
  near(state.stock[2],19.82);
  near(state.dust,24.18+quarryV2.dust[2]/2);
  assert.equal(state.field[0].hp,ores[2].hp/2);
  assert.equal(state.field[0].x,345);
  assert.equal(state.field[1].remaining,640);
  assert.deepEqual(state.crew,Array(8).fill('universal'));
  assert.ok(adapter.save(state));
  assert.equal(map.get('deep-mining-quarry-v2'),previous);
  assert.deepEqual(adapter.load().state,state);
});
