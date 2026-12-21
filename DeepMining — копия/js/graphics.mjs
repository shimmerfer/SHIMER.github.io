import { config, droneRoles, ores } from './economy.mjs';
import { isDeposit, rockScale } from './field.mjs';
import { TAU, randomFrom, polygon, line, ellipse, glow, rockArt } from './art.mjs';
import { depthArt, depthPassage, depths, descentMs } from './depth-art.mjs';

const gainFormat = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const gain = amount => amount > 0 && amount < .005 ? '<0,01' : gainFormat.format(amount);

function layer(width, height, density) {
  const image = document.createElement('canvas');
  image.width = Math.max(1, Math.round(width * density));
  image.height = Math.max(1, Math.round(height * density));
  const ctx = image.getContext('2d');
  ctx.setTransform(image.width / width, 0, 0, image.height / height, 0, 0);
  return { image, ctx };
}

const cracks = [
  [[-31,-7],[-19,-10],[-14,-3],[-1,-3],[6,4],[12,3],[20,12],[32,15]],
  [[-14,-3],[-16,7],[-11,14],[-9,24]],
  [[6,4],[9,-7],[19,-13],[22,-23]],
  [[12,3],[21,1],[27,-5],[36,-9]],
  [[-1,-3],[-2,-16],[-6,-20],[-5,-29]],
  [[20,12],[17,17],[20,24]],
  [[-9,24],[-3,18],[0,9],[6,4]],
  [[9,-7],[5,-11],[8,-19],[14,-22]],
];

function fracture(ctx, damage) {
  const overall = Math.min(cracks.length, Math.max(.27, damage * 8.7));
  for (let index = 0; index < Math.ceil(overall); index++) {
    const crack = cracks[index];
    const size = Math.min(1, overall - index) * (crack.length - 1);
    const count = Math.floor(size);
    const path = crack.slice(0,count + 1);
    if (count < crack.length - 1) path.push(crack[count].map((n, axis)=>n + (crack[count + 1][axis] - n) * (size - count)));
    line(ctx, path, '#2b202ab5', 2.55 + damage);
    line(ctx, path, '#27232ce8', 1.05 + damage);
    line(ctx, path.map(([x, y])=>[x-.68,y-.9]), '#fff2d6ae', .75);
  }
}

function pickArt(ctx, swing) {
  ctx.save();
  ctx.rotate(-.63 + swing * 1.27);
  ellipse(ctx, 1, 21, 21, 5, '#54473334');
  polygon(ctx, [[-3,-22],[2,-22],[4,24],[1,30],[-5,29],[-6,21]], '#97603b', '#4b352a', 1.55);
  polygon(ctx, [[-2,-20],[0,-20],[-1,27],[-4,27]], '#d5a071');
  for (let i=0;i<5;i++) line(ctx,[[-4,13+i*3],[2,11+i*3]], '#725442', 1.25);
  polygon(ctx, [[-29,-10],[-21,-19],[-5,-26],[8,-25],[23,-20],[31,-11],[32,-4],[23,-12],[10,-16],[-4,-17],[-17,-14]],
    '#81919a','#414956',1.8);
  polygon(ctx, [[-29,-10],[-21,-19],[-5,-26],[8,-25],[23,-20],[31,-11],[20,-16],[7,-21],[-5,-22],[-19,-17]], '#d9e3df');
  polygon(ctx, [[-6,-23],[5,-23],[7,-17],[3,-12],[-5,-13],[-9,-17]],'#ccb98e','#665e54',1);
  line(ctx, [[-6,-20],[4,-20]], '#fff1be', 1.2);
  ctx.restore();
}

export class Graphics {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sprites = new Map();
    this.particles = [];
    this.numbers = [];
    this.bursts = [];
    this.effects = new Map();
    this.drawOrder = [];
    this.orderDirty = true;
    this.depth = game.state.unlocked;
    this.transition = null;
    this.swingAt = -Infinity;
    this.shakeAt = -Infinity;
    this.last = performance.now();
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    const rand = randomFrom(74632);
    this.motes = Array.from({length: 23},()=>({x:rand(),y:rand(),phase:rand()*TAU,size: .6 + rand()*1.1}));
    this.descentMotes = Array.from({length:44},()=>({x:rand(),y:rand(),phase:rand()*TAU,size: .5 + rand()*2}));
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height || !this.ctx || (width === this.width && height === this.height)) return;
    this.width = width;
    this.height = height;
    this.density = Math.min(devicePixelRatio || 1, 1.65, Math.sqrt(1340000 / (width * height)));
    this.canvas.width = Math.round(width * this.density);
    this.canvas.height = Math.round(height * this.density);
    this.ctx.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.sx = width / config.fieldWidth;
    this.sy = height / config.fieldHeight;
    this.scale = Math.min(this.sx * (width <= 710 ? 1.22 : 1), this.sy);
    this.game.setProjection(this.sx,this.sy,this.scale);
    this.background = this.makeBackground(this.depth);
    if (this.transition) this.transition.outgoing = this.makeBackground(this.transition.from);
    const now = performance.now();
    this.draw(now,null,[],this.travel(now));
  }

  makeBackground(index) {
    const background = layer(this.width, this.height, this.density);
    background.ctx.scale(this.sx,this.sy);
    depthArt(background.ctx,index);
    return background.image;
  }

  setDepth(index, now, animate) {
    if (index === this.depth) return;
    const from = this.depth;
    const outgoing = this.background;
    this.depth = index;
    if (!outgoing) return;
    this.background = this.makeBackground(index);
    if (animate) this.transition = { from, to:index, outgoing, start:now, duration:this.motion.matches ? 330 : descentMs };
  }

  travel(now) {
    if (!this.transition) return null;
    const progress = (now-this.transition.start)/this.transition.duration;
    if (progress >= 1) {
      this.transition = null;
      return null;
    }
    return { ...this.transition, progress:Math.max(0,progress) };
  }

  sprite(index, variant) {
    const key = index * 3 + variant;
    if (!this.sprites.has(key)) {
      const { image, ctx } = layer(130, 123, 1.7);
      ctx.translate(65,84);
      rockArt(ctx,index,variant);
      this.sprites.set(key,image);
    }
    return this.sprites.get(key);
  }

  event(type, detail, now) {
    if (type === 'rift' || type === 'reset') {
      this.effects.clear();
      this.particles.length = 0;
      this.numbers.length = 0;
      this.bursts.length = 0;
      this.swingAt = -Infinity;
      this.shakeAt = -Infinity;
      this.transition = null;
      this.orderDirty = true;
      this.setDepth(this.game.state.unlocked,now,false);
    }
    if (type === 'unlock') this.setDepth(this.game.state.unlocked,now,true);
    if (type === 'spawn') {
      this.orderDirty = true;
      this.effects.set(detail.index, { hit:-Infinity,spawn:now });
    }
    if (type === 'buy' && detail.id === 'slots') {
      this.orderDirty = true;
      this.effects.set(this.game.state.field.length-1, { hit:-Infinity,spawn:now });
    }
    if (type !== 'impact') return;
    const { impacts, critical, drone } = detail;
    if (drone === undefined) this.swingAt = now;
    if (drone === undefined && (critical || impacts.some(impact=>impact.exhausted || impact.broken.length > 1))) this.shakeAt = now;
    for (const impact of impacts) {
      const prior = this.effects.get(impact.index);
      this.effects.set(impact.index, { hit:now, spawn:prior?.spawn ?? -Infinity });
      const site = impact.point;
      if (impact.broken.length) this.bursts.push({ site, now, color:ores[impact.layer].colors[0],
        strong:impact.exhausted || impact.broken.length > 1 });
      const label = `−${gain(impact.damage)}`;
      const color = critical ? '#ffe19c' : drone === undefined ? '#fff1d2' : '#caffeb';
      this.numbers.push({ site, label, now, color, size: critical ? 19 : 15, offset: 0 });
      if (impact.broken.length > 1) {
        const layers = impact.broken.length;
        this.numbers.push({ site, label: `${layers} ${layers < 5 ? 'СЛОЯ' : 'СЛОЁВ'}`, now, color: '#ffe5a7', size: 12, offset: 14, reward: true });
      } else if (drone === undefined && this.game.state.field.length < 13) {
        const { amount,dust } = impact.rewards[0];
        this.numbers.push({ site, label:`+${gain(amount)} · +${gain(dust)} ✦`, now, color:'#ffe5a7', size:10, offset:12, reward:true });
      }
      this.scatter(site, impact, critical);
    }
    if (this.numbers.length > 58) this.numbers.splice(0, this.numbers.length - 58);
    if (this.bursts.length > 24) this.bursts.splice(0,this.bursts.length-24);
  }

  scatter(site, impact, critical) {
    if (!this.game.state.settings.particles) return;
    const layers = impact.broken.length;
    const detail = this.motion.matches ? .30 : this.width < 630 ? .62 : 1;
    const budget = this.width < 630 ? 125 : 220;
    const count = Math.min(budget-this.particles.length,Math.ceil(detail * (layers ? Math.min(42,16+layers*6) : critical ? 11 : 5)));
    for (let i = 0; i < count; i++) {
      const ore = ores[layers ? impact.broken[i % layers] : impact.layer];
      const angle = Math.random() * TAU, velocity = (14 + Math.random() * 85) * (layers ? 1.53 : 1);
      this.particles.push({
        site, x: (Math.random() - .5) * 29, y: (Math.random() - .5) * 16,
        vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 42,
        size: 1.3 + Math.random() * (layers ? 6.6 : 3.4), angle,
        color: ore.colors[i % 4], life: .24 + Math.random() * (layers ? .58 : .3), age: 0, dust: i % 4 === 0,
      });
    }
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * config.fieldWidth, y: (event.clientY - rect.top) / rect.height * config.fieldHeight };
  }

  draw(now, cursor, selected, travel) {
    if (!this.background) return;
    const delta = Math.min(.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const ctx = this.ctx;
    const elapsed = now - this.shakeAt;
    const shake = this.game.state.settings.shake && !this.motion.matches ? Math.max(0, 1 - elapsed / 182) * 3.1 : 0;
    const motion = travel && !this.motion.matches ? Math.sin(travel.progress*Math.PI) : 0;
    const cover = motion > 0 ? 1+motion*.17 : 1;
    ctx.save();
    if (motion > 0) {
      ctx.translate(this.width*.5,this.height*(.5-motion*.016));
      ctx.scale(cover,cover);
      ctx.translate(-this.width*.5,-this.height*.5);
    }
    if (travel) {
      const fade = this.motion.matches ? travel.progress : Math.max(0,Math.min(1,(travel.progress-.48)/.37));
      ctx.drawImage(travel.outgoing,0,0,this.width,this.height);
      ctx.globalAlpha=fade;
      ctx.drawImage(this.background,0,0,this.width,this.height);
      ctx.globalAlpha=1;
    } else ctx.drawImage(this.background,0,0,this.width,this.height);
    ctx.save();
    if (shake > 0) ctx.translate(Math.sin(elapsed*.074)*shake, Math.cos(elapsed*.086)*shake*.7);
    if (cursor) this.drawRange(ctx, cursor, selected.length);
    const field = this.game.state.field;
    if (this.orderDirty) {
      this.drawOrder = field.map((_,index)=>index)
        .sort((a,b)=>(field[a].y ?? config.fieldHeight)-(field[b].y ?? config.fieldHeight));
      this.orderDirty = false;
    }
    for (const index of this.drawOrder) {
      if (isDeposit(field[index])) this.drawSite(ctx,index,now,selected.includes(index));
    }
    for (const drone of this.game.aircraft) this.drawDrone(ctx, drone, now);
    this.drawBursts(ctx,now);
    this.drawParticles(ctx, delta);
    if (cursor) this.drawPick(ctx, cursor, now);
    this.drawNumbers(ctx, now);
    if (this.game.state.settings.particles && !this.motion.matches) this.drawMotes(ctx, now);
    ctx.restore();
    ctx.restore();
    if (motion > 0) {
      const particles = this.game.state.settings.particles ? this.descentMotes.slice(0,this.width < 630 ? 24 : 44) : [];
      depthPassage(ctx,this.width,this.height,travel.progress,travel.from,travel.to,particles);
    }
  }

  drawRange(ctx, cursor, count) {
    const x = cursor.x * this.sx, y = cursor.y * this.sy;
    const size = this.game.screenRadius;
    ctx.save();
    ctx.setLineDash([4,3]);
    const accent = depths[this.depth].light;
    ellipse(ctx,x,y,size,size,`${accent}${count?'36':'20'}`,this.depth>2 ? `${accent}b1` : count ? '#785a3cb8' : '#7b685768',1);
    ctx.restore();
  }

  drawSite(ctx, index, now, selected) {
    const slot = this.game.state.field[index];
    const effect = this.effects.get(index);
    const x = slot.x * this.sx, y = slot.y * this.sy;
    const scale = this.scale * rockScale;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    const pulse = Math.max(0,1 - (now - (effect?.hit ?? -Infinity)) / 250);
    const grow = Math.min(1,(now - (effect?.spawn ?? -Infinity)) / 330);
    const ore = ores[slot.layer], damage = 1 - slot.hp / ore.hp;
    if (selected) {
      const light = depths[this.depth].light;
      ellipse(ctx,0,9,47,24,`${light}35`,`${light}d0`,1.8);
    }
    ctx.save();
    if (slot.layer >= 7) ctx.scale(1,Math.min(1,this.sy*.68/scale));
    if (!this.motion.matches) {
      if (pulse > 0 && this.game.state.settings.shake) ctx.translate(Math.sin(pulse*13)*pulse*2.1,-pulse*.75);
      if (grow < 1) {
        ctx.globalAlpha = .25 + .75 * grow;
        ctx.scale(.72 + .28 * grow,.72 + .28 * grow);
        ctx.translate(0,8*(1-grow));
      }
    }
    ctx.drawImage(this.sprite(slot.layer,index % 3),-65,-84,130,123);
    if (damage > .002) fracture(ctx,damage);
    ctx.restore();
    if (selected || damage > .002) {
      ctx.fillStyle = '#241e28cf';
      ctx.fillRect(-21,31,42,4.1);
      ctx.fillStyle = depths[this.depth].light;
      ctx.fillRect(-21,31,42*(1-damage),3);
    }
    ctx.restore();
  }

  drawBursts(ctx,now) {
    this.bursts = this.bursts.filter(burst=>now-burst.now < 340);
    for (const burst of this.bursts) {
      const t = (now-burst.now)/340;
      const x = burst.site.x*this.sx, y = burst.site.y*this.sy;
      const spread = (22+t*(burst.strong?61:31))*this.scale;
      ctx.save();
      ctx.globalAlpha = (1-t)**1.35;
      glow(ctx,x,y-2,spread,spread*.56,`${burst.color}${burst.strong?'c9':'83'}`);
      if (this.game.state.settings.particles && !this.motion.matches) {
        for (let i=0;i<6;i++) {
          const angle=i*TAU/6+burst.site.x;
          const dx=Math.cos(angle)*spread, dy=Math.sin(angle)*spread*.61;
          line(ctx,[[x+dx*.33,y+dy*.33],[x+dx*.66-2,y+dy*.66],[x+dx,y+dy]],'#fff3ceac',burst.strong?1.8:1);
        }
      }
      ctx.restore();
    }
  }

  drawPick(ctx, cursor, now) {
    const decay = Math.max(0,1-(now-this.swingAt)/220);
    const swing = this.motion.matches ? 0 : Math.sin(decay * 2.45) * decay;
    const scale = Math.max(.64,this.scale*.9);
    ctx.save();
    ctx.translate(cursor.x*this.sx + 12,cursor.y*this.sy+14);
    ctx.scale(scale,scale);
    if (swing > .25) {
      ctx.beginPath();
      ctx.ellipse(-11,-9,32,14,-.47,-2.14,-.06);
      ctx.strokeStyle = '#fff0d4ad';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    pickArt(ctx,swing);
    ctx.restore();
  }

  drawDrone(ctx, drone, now) {
    const {accent,glow:beam} = droneRoles[drone.role];
    const scale = Math.max(.5, this.scale*.85);
    const hover = this.motion.matches ? 0 : Math.sin(now*.006+drone.id*2.1)*3*scale;
    const x = drone.x*this.sx, y = drone.y*this.sy+hover;
    const age = this.game.time-drone.fired;
    if (age < 245 && drone.beamTarget !== undefined) {
      const target = drone.beamTarget;
      const fade = 1-age/245;
      const targetX = target.x*this.sx, targetY = target.y*this.sy;
      ctx.save();
      ctx.globalAlpha=fade;
      polygon(ctx,[[x-5,y+5],[x+5,y+5],[targetX,targetY]],`${accent}53`);
      line(ctx,[[x,y+5],[targetX,targetY]],beam,fade*2.6);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    glow(ctx,6,18,36,14,'#413e3779');
    ctx.rotate(Math.cos(drone.angle)*.12);
    line(ctx,[[-27,-5],[-12,0],[12,0],[27,-5]],'#4d555b',4.2);
    ellipse(ctx,-27,-7,11,4,'#596f775b','#4a626b',.95);
    ellipse(ctx,27,-7,11,4,'#596f775b','#4a626b',.95);
    const spin = this.motion.matches ? 0 : Math.sin(now*.043+drone.id)*9;
    line(ctx,[[-27-spin,-7],[-27+spin,-7]],'#d6e5db',1);
    line(ctx,[[27+spin,-7],[27-spin,-7]],'#d6e5db',1);
    polygon(ctx,[[-17,-3],[-11,-11],[10,-12],[18,-3],[14,6],[1,10],[-13,6]],'#456d72','#374f58',1.3);
    polygon(ctx,[[-17,-3],[-11,-11],[10,-12],[18,-3],[6,0],[-7,1]],accent);
    polygon(ctx,[[-11,1],[1,4],[13,1],[10,6],[0,9],[-8,6]],'#324d55');
    line(ctx,[[-6,3],[0,4],[6,3]],beam,1.7);
    ctx.restore();
  }

  drawParticles(ctx, delta) {
    if (!this.game.state.settings.particles) {
      this.particles.length = 0;
      return;
    }
    this.particles = this.particles.filter(bit=>bit.age < bit.life);
    for (const bit of this.particles) {
      bit.age += delta;
      bit.x += bit.vx*delta;
      bit.y += bit.vy*delta;
      bit.vy += (bit.dust ? 95 : 331)*delta;
      bit.angle += delta*4.4;
      ctx.save();
      ctx.translate(bit.site.x*this.sx+bit.x*this.scale,bit.site.y*this.sy+bit.y*this.scale);
      ctx.rotate(bit.angle);
      const s = bit.size*this.scale;
      const alpha = Math.max(0,1-bit.age/bit.life);
      ctx.globalAlpha = bit.dust ? alpha*.32 : alpha;
      if (bit.dust) glow(ctx,0,0,s*2.1,s*1.35,bit.color);
      else {
        polygon(ctx,[[-s*.52,s*.22],[-s*.13,-s*.55],[s*.52,-s*.24],[s*.4,s*.45]],bit.color);
        line(ctx,[[-s*.52,s*.22],[-s*.13,-s*.55],[s*.52,-s*.24]],'#fff4dc9e',.7);
      }
      ctx.restore();
    }
  }

  drawNumbers(ctx, now) {
    this.numbers = this.numbers.filter(number=>now-number.now < (number.reward ? 820 : 620));
    for (const number of this.numbers) {
      const t = (now-number.now)/(number.reward ? 820 : 620);
      const size = Math.round(number.size * Math.max(.78,Math.min(1.2,this.scale*1.3)));
      const x = number.site.x*this.sx, y = number.site.y*this.sy - 10 - number.offset - t*40;
      ctx.save();
      ctx.globalAlpha = Math.min(1,(1-t)*2.65);
      ctx.font = `750 ${size}px "Segoe UI",sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size>14 ? 3.3 : 2.6;
      ctx.strokeStyle = '#543e32';
      ctx.fillStyle = number.color;
      ctx.strokeText(number.label,x,y);
      ctx.fillText(number.label,x,y);
      ctx.restore();
    }
  }

  drawMotes(ctx, now) {
    const light=depths[this.depth].light;
    for (const mote of this.motes) {
      const x = (mote.x + Math.cos(now*.0008+mote.phase)*.013) * this.width;
      const y = (mote.y + Math.sin(now*.001+mote.phase)*.026) * this.height;
      ctx.globalAlpha=.21+.18*Math.sin(now*.0017+mote.phase);
      ellipse(ctx,x,y,mote.size,mote.size*.78,light);
    }
    ctx.globalAlpha=1;
  }
}
