import { config, ores } from './economy.mjs';

export const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

export function randomFrom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function outline(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let index = 1; index < points.length; index++) ctx.lineTo(...points[index]);
}

export function polygon(ctx, points, fill, stroke, weight = 1) {
  outline(ctx, points);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
}

export function line(ctx, points, color, weight = 1) {
  outline(ctx, points);
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

export function ellipse(ctx, x, y, rx, ry, fill, stroke, weight = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
}

export function glow(ctx, x, y, width, height, from, to = '#0000') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, from);
  light.addColorStop(1, to);
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

const basin = [
  [88,204],[108,142],[186,101],[284,80],[388,72],[534,63],[671,79],[770,91],[862,125],[904,168],
  [934,238],[932,319],[907,403],[879,468],[807,514],[672,533],[552,540],[424,542],[288,526],
  [199,503],[121,455],[81,402],[59,333],[62,264],
];

function stairEdge(scale, elevation, amplitude) {
  return basin.map(([x, y], i) => [
    500 + (x - 500) * scale + Math.sin(i * 3.2) * amplitude,
    310 + (y - 310) * scale - elevation + Math.cos(i * 2.8) * amplitude * .53,
  ]);
}

function terrainLayer(ctx, outer, inner, style, height, rand) {
  const rim = inner.map(([x, y], i) => [x + Math.sin(i) * height * .32, y - height * (1.1 + Math.cos(i) * .32)]);
  polygon(ctx, outer, style.top);
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    polygon(ctx, [rim[i], rim[j], inner[j], inner[i]], i < 10 || i > 21 ? style.shadow : style.light);
    if (i % 3 !== 2) {
      const a = rim[i], b = rim[j], c = inner[j];
      polygon(ctx, [a, b, [mix(b[0], c[0], .52), mix(b[1], c[1], .52)]], i > 10 && i < 21 ? '#ffebc552' : '#f5daa635');
      line(ctx, [[mix(a[0], inner[i][0], .32), mix(a[1], inner[i][1], .32)],
        [mix(b[0], c[0], .44), mix(b[1], c[1], .44)]], '#563d322e', .8 + rand());
    }
  }
  polygon(ctx, rim, null, style.rim, 1.2);
}

function gravel(ctx, x, y, size, rand, muted = false) {
  const color = muted ? ['#a49079','#b7a58d','#9c856f'] : ['#b2a28f','#c6b598','#938677','#b59e85'];
  const shape = [[x-size*.8,y],[x-size*.37,y-size*.31],[x+size*.22,y-size*.37],[x+size*.6,y-size*.1],[x+size*.65,y+size*.25],[x,y+size*.3]];
  ellipse(ctx, x + size * .2, y + size * .25, size * .8, size * .3, '#54413336');
  polygon(ctx, shape, color[Math.floor(rand() * color.length)]);
  polygon(ctx, [shape[0],shape[1],shape[2],shape[3],[x,y+size*.04]], '#f5e1bb70');
  line(ctx, [shape[3], shape[4], shape[5]], '#71615478', 1);
}

function tuft(ctx, x, y, size, rand) {
  ellipse(ctx, x + size * .2, y, size * .75, size * .19, '#62583938');
  for (let i = 0; i < 6; i++) {
    const dx = (rand() - .5) * size * 1.7;
    const dy = (.25 + rand() * .85) * size;
    polygon(ctx, [[x+dx*.13,y],[x+dx-1.6,y-dy*.61],[x+dx,y-dy],[x+dx*.34+1.5,y-1]],
      ['#8e9770','#999f7b','#657f73','#b4ae79'][i % 4]);
  }
}

function crate(ctx, x, y, size, color = '#876b4d') {
  polygon(ctx, [[x,y],[x+size,y-4],[x+size*1.35,y+size*.54],[x+size*.28,y+size*.8]],
    '#57442f45');
  polygon(ctx, [[x,y],[x+size*.7,y-4],[x+size,y+size*.2],[x+size*.3,y+size*.47]], '#b49a72', '#654b36', .8);
  polygon(ctx, [[x,y],[x+size*.3,y+size*.47],[x+size*.3,y+size*.93],[x,y+size*.54]], color, '#654b36', .8);
  polygon(ctx, [[x+size*.3,y+size*.47],[x+size,y+size*.2],[x+size,y+size*.64],[x+size*.3,y+size*.93]], '#8b6a48', '#654b36', .8);
  line(ctx, [[x+size*.14,y+size*.23],[x+size*.81,y+size*.04],[x+size*.81,y+size*.66]], '#ddc3a0', 1.1);
}

function fieldCamp(ctx) {
  const x = 849, y = 521;
  polygon(ctx, [[x-12,y+4],[x+21,y-19],[x+78,y-8],[x+99,y+27],[x+43,y+37]], '#63524147');
  polygon(ctx, [[x,y-6],[x+44,y-22],[x+63,y-3],[x+18,y+13]], '#b9c5ba', '#626a61');
  polygon(ctx, [[x,y-6],[x+18,y+13],[x+18,y+29],[x,y+10]], '#6f7a72', '#585950');
  polygon(ctx, [[x+18,y+13],[x+63,y-3],[x+63,y+15],[x+18,y+29]], '#829689', '#58685c');
  polygon(ctx, [[x+29,y+14],[x+42,y+9],[x+42,y+21],[x+29,y+25]], '#496260', '#c4b8a1', .85);
  polygon(ctx, [[x+47,y+7],[x+57,y+4],[x+57,y+10],[x+47,y+13]], '#314c51');
  for (let i = 0; i < 6; i++) line(ctx, [[x+8+i*7,y-8-i*2.7],[x+23+i*7,y+9-i*2.7]], '#83968b', 1.25);
  crate(ctx, x - 25, y + 22, 16);
  crate(ctx, x - 8, y + 32, 12, '#746d51');
  crate(ctx, x + 72, y + 14, 14);
  const pad = [[x+37,y+39],[x+59,y+28],[x+89,y+34],[x+99,y+46],[x+68,y+57],[x+46,y+51]];
  polygon(ctx, pad, '#a08e71', '#726450', 1);
  ellipse(ctx, x + 68, y + 42, 17, 7, '#c2bb95a0', '#e4d6aa', 1.3);
  line(ctx, [[x+60,y+40],[x+63,y+45],[x+72,y+42],[x+68,y+37],[x+72,y+42],[x+77,y+43]], '#f7e5b3', 1.5);
  line(ctx, [[x+58,y-12],[x+58,y-45],[x+60,y-45]], '#5b6055', 1.75);
  polygon(ctx, [[x+59,y-44],[x+77,y-40],[x+71,y-33],[x+59,y-36]], '#b87642');
}

export function quarryArt(ctx) {
  const { fieldWidth: width, fieldHeight: height } = config;
  const rand = randomFrom(82079);
  const backing = ctx.createLinearGradient(0, 0, width * .88, height);
  backing.addColorStop(0, '#d7c09a');
  backing.addColorStop(.47, '#c5ab86');
  backing.addColorStop(1, '#9d866b');
  ctx.fillStyle = backing;
  ctx.fillRect(0, 0, width, height);

  const terraces = [stairEdge(1.43, 26, 13), stairEdge(1.28, 17, 10), stairEdge(1.13, 9, 6), basin];
  terrainLayer(ctx, terraces[0], terraces[1], { top: '#c7ae8b', shadow: '#927965', light: '#e1c49b', rim: '#aa8d6e' }, 18, rand);
  terrainLayer(ctx, terraces[1], terraces[2], { top: '#d9bb8f', shadow: '#a5876b', light: '#d8b991', rim: '#f1d6a5' }, 12, rand);
  terrainLayer(ctx, terraces[2], terraces[3], { top: '#d7bd93', shadow: '#a98b71', light: '#eacc9c', rim: '#f4ddb3' }, 14, rand);
  const floor = ctx.createLinearGradient(75, 120, 970, 485);
  floor.addColorStop(0, '#ecd4ad');
  floor.addColorStop(.38, '#e8cea7');
  floor.addColorStop(.78, '#d4bc98');
  floor.addColorStop(1, '#c3aa88');
  polygon(ctx, basin, floor, '#a991733f');
  ctx.save();
  polygon(ctx, basin);
  ctx.clip();
  glow(ctx, 326, 202, 495, 415, '#fff0cc83');
  glow(ctx, 846, 173, 274, 128, '#80654950');
  glow(ctx, 345, 479, 322, 106, '#aa815d38');
  const tracks = [
    [[53,116],[129,155],[144,200],[131,248],[145,309],[191,370],[240,402],[299,426],[378,447],[536,464],[669,480],[788,518],[936,577]],
    [[886,121],[808,164],[762,182],[681,189],[579,164],[469,126],[359,124],[267,147],[192,182]],
  ];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const track of tracks) {
    line(ctx, track, '#b293721e', 32);
    const shifted = track.map(([x,y])=>[x-5,y+6]);
    line(ctx, shifted, '#a38a6a22', 1.8);
    line(ctx, track.map(([x,y])=>[x+7,y-4]), '#fff2ce50', 1.6);
  }
  ctx.restore();

  for (let i = 0; i < 420; i++) {
    const x = rand() * width, y = rand() * height;
    const outside = Math.hypot((x-500)/457,(y-296)/242) > 1;
    const size = rand() ** 3 * (outside ? 14 : 7) + .5;
    polygon(ctx, [[x,y],[x+size*.58,y-size*.23],[x+size,y+size*.05],[x+size*.18,y+size*.22]],
      i % 3 === 0 ? '#f5e3c272' : i % 3 === 1 ? '#88705937' : '#a1856f35');
    if (outside && i % 13 === 0) gravel(ctx, x, y, 4 + rand() * 12, rand, true);
  }
  for (let i = 0; i < 1550; i++) {
    const x = rand() * width, y = rand() * height, s = rand() * 1.65 + .3;
    ctx.fillStyle = i % 3 === 0 ? '#fff1cf48' : '#896b4f28';
    ctx.fillRect(x, y, s, s * .75);
  }

  for (const [x,y,size] of [[47,225,17],[83,158,13],[156,104,10],[246,82,12],[750,81,12],[863,117,13],[911,148,18],
    [945,375,18],[841,483,12],[159,512,16],[40,438,21],[114,468,14],[194,534,12],[440,550,9],[681,557,13]]) {
    for (let i = 0; i < 3; i++) tuft(ctx, x + i * 7, y + rand() * 11, size * (.72 + rand() * .5), rand);
    gravel(ctx, x - 8, y + 2, size * .7, rand);
  }
  // The cut ramp and its two retaining walls mark the entrance to the excavation.
  const ramp = [[20,1],[72,1],[120,73],[146,112],[176,116],[167,137],[133,133],[102,103],[57,54]];
  polygon(ctx, ramp, '#d5b68b', '#a18566', 1.5);
  line(ctx, [[31,0],[69,43],[104,94],[137,119],[169,126]], '#ab8d6b', 1.6);
  line(ctx, [[53,0],[89,42],[125,92],[151,111]], '#eee0bc', 1.6);
  for (const [x,y] of [[41,20],[57,42],[72,63],[89,85],[107,107],[120,118],[162,103]]) {
    line(ctx, [[x,y-6],[x,y+4]], '#7f664a', 2);
    line(ctx, [[x-3,y-3],[x+3,y-4]], '#e4c997', 1);
  }
  fieldCamp(ctx);
  for (const [x,y] of [[220,115],[749,128],[110,362],[719,486]]) {
    line(ctx, [[x+1,y+1],[x+12,y+6]], '#51482b40', 2.4);
    line(ctx, [[x,y-10],[x,y+1]], '#70634e', 1.5);
    polygon(ctx, [[x,y-10],[x+9,y-9],[x+6,y-5],[x,y-6]], '#af7f41');
  }
}

const profiles = [
  [[-38,10],[-34,-12],[-21,-28],[-3,-33],[21,-27],[34,-16],[39,1],[34,15],[15,26],[-11,25],[-29,19]],
  [[-38,12],[-35,-7],[-26,-19],[-5,-29],[16,-26],[31,-19],[40,-4],[38,14],[21,23],[-11,25],[-29,21]],
  [[-37,15],[-34,-9],[-21,-16],[-16,-30],[12,-28],[31,-21],[34,-8],[40,3],[35,19],[15,24],[-15,25]],
  [[-40,11],[-33,-7],[-27,-26],[-9,-25],[9,-34],[30,-19],[35,-10],[40,9],[29,20],[7,26],[-24,22]],
  [[-36,10],[-28,-13],[-12,-35],[8,-35],[14,-41],[30,-22],[34,-10],[40,14],[26,19],[0,26],[-25,21]],
  [[-38,10],[-29,-15],[-18,-20],[-5,-35],[19,-29],[34,-20],[41,0],[33,17],[16,23],[-14,25],[-32,18]],
  [[-39,14],[-32,-11],[-18,-25],[1,-28],[17,-26],[32,-19],[41,5],[34,20],[14,26],[-15,26],[-30,21]],
  [[-37,13],[-30,-12],[-16,-21],[2,-25],[19,-23],[31,-13],[38,4],[33,18],[14,24],[-14,24],[-30,20]],
  [[-37,13],[-31,-12],[-13,-25],[2,-23],[17,-27],[32,-15],[39,1],[33,17],[13,24],[-16,22],[-31,18]],
];

function gem(ctx, x, y, height, width, angle, colors) {
  const [light,main,shade,dark] = colors;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  const half = width / 2;
  const tip = [half*.17,-height], left = [-half,-height*.64], ridge = [half*.24,-height*.68], right = [half,-height*.57];
  polygon(ctx, [[-half*.7,0],left,tip,right,[half*.72,0]], main, shade, .6);
  polygon(ctx, [left,tip,ridge], light);
  polygon(ctx, [ridge,tip,right], '#fff0d944');
  polygon(ctx, [ridge,right,[half*.72,0],[0,0]], shade);
  polygon(ctx, [[0,0],ridge,[half*.15,-height*.26],[half*.72,0]], dark);
  line(ctx, [[-half*.66,-1],left,tip,ridge,[0,0]], '#fff8e2b0', .75);
  line(ctx, [[-half*.29,-height*.17],[-half*.23,-height*.47]], '#fff8e255', .7);
  ctx.restore();
}

export function rockArt(ctx, index, variant) {
  const rand = randomFrom(31831 + 431 * variant + 4889 * index);
  const ore = ores[index];
  const [light,main,shade,dark] = ore.colors;
  const rim = (profiles[index] ?? profiles.at(-1)).map(([x,y])=>[x+(rand()-.5)*5,y+(rand()-.5)*5]);
  const vein = ['#d3d9d9','#e9a47e','#f6db9c','#ffbe82','#abb5ca','#e0f3ff','#f9d15b','#bb92e7','#bcfff3'][index] ?? light;
  glow(ctx, 7, 17, 58, 24, '#44352e9e');
  ellipse(ctx, 3, 18, 38, 12, '#53453444');
  ctx.save();
  ctx.rotate((variant - 1) * .035);
  polygon(ctx, rim, shade, dark, 1.4);
  ctx.save();
  polygon(ctx, rim);
  ctx.clip();
  const core = [[-19,-7],[-9,-19],[12,-16],[24,-1],[12,7],[-7,12]];
  for (let i = 0; i < rim.length; i++) {
    const j = (i+1) % rim.length;
    const inner = core[Math.floor(i * core.length / rim.length)];
    const other = core[Math.floor(j * core.length / rim.length)];
    polygon(ctx, [rim[i], rim[j], other, inner], [main,light,main,shade,main,shade,dark,shade,dark,shade,main][i]);
    polygon(ctx, [rim[i],other,inner], i < 6 ? '#fff5d52d' : '#201f2744');
  }
  polygon(ctx, core, main);
  polygon(ctx, [core[0],core[1],core[2],[4,-3],core[5]], light);
  polygon(ctx, [core[2],core[3],core[4],[4,-3]], shade);
  line(ctx, [core[0],core[1],core[2],[4,-3],core[5]], `${light}b3`, 1);
  for (let i = 0; i < 132; i++) {
    const x = rand()*90 - 45, y=rand()*75 - 44, size= .5 + rand() ** 2 * 4.5;
    polygon(ctx, [[x,y],[x+size*.55,y-size*.3],[x+size,y],[x+size*.59,y+size*.37]],
      i % 3 === 0 ? '#fff4d743' : i % 3 === 1 ? `${dark}50` : `${shade}52`);
  }
  for (const band of [[[-39,7],[-25,1],[-13,4],[2,1],[17,-5],[36,-2]], [[-41,15],[-20,13],[-8,16],[12,11],[26,12],[39,7]]]) {
    line(ctx,band,`${dark}69`,index===2 ? 3 : 1.3);
    line(ctx,band.map(([x,y])=>[x,y-1]),`${vein}a0`,index===1 || index===2 ? 1.3 : .8);
  }
  if (index >= 3 && index <= 6) {
    for (let i = 0; i < 15; i++) {
      const x = (rand()-.5)*70, y = (rand()-.5)*34 - 4, s = rand()*7 + 1.5;
      const points=[[x-s*.5,y],[x-s*.28,y-s*.48],[x+s*.36,y-s*.36],[x+s*.62,y+s*.28],[x,y+s*.59]];
      polygon(ctx,points,vein,shade,.55);
      polygon(ctx,[points[0],points[1],points[2],[x,y]],'#fff9e38c');
      polygon(ctx,[points[2],points[3],points[4],[x,y]],`${main}c2`);
    }
  }
  ctx.restore();
  line(ctx,rim.slice(0,6),`${light}ca`,.85);
  if (index >= 7) {
    const shards = index === 7
      ? [[-21,-4,30,13,-.37],[-8,-10,52,16,-.3],[6,-13,63,18,.12],[20,-5,44,16,.47],[5,4,36,13,.4]]
      : [[-23,0,25,15,-.63],[-13,-11,48,20,-.35],[5,-16,60,26,.17],[23,-2,36,18,.56],[8,6,36,18,-.16]];
    glow(ctx,1,-17,50,48,`${main}60`);
    for (const spec of shards) gem(ctx,...spec,ore.colors);
  }
  ctx.restore();
}

export function oreIcon(index) {
  const [light,main,shade,dark] = ores[index].colors;
  const shapes = [
    '2,16 4,9 10,4 17,5 22,10 23,16 17,21 7,21',
    '2,16 3,11 8,7 13,5 19,7 23,12 22,18 16,21 5,20',
    '1,17 4,12 7,11 9,5 17,5 21,9 20,13 23,17 20,21 5,22',
    '1,17 5,10 8,6 13,7 16,3 22,9 23,16 17,21 6,22',
    '2,16 5,11 8,5 14,4 17,2 22,12 23,17 16,21 6,21',
    '2,17 5,11 9,7 12,3 19,5 23,11 22,18 16,21 6,22',
    '2,16 4,10 9,9 12,4 17,6 21,8 23,14 21,18 15,21 6,21',
    '2,17 5,10 8,12 9,5 13,2 17,5 17,8 20,6 22,9 22,17 16,22 8,22',
    '2,14 5,7 10,7 12,2 16,3 19,7 22,8 23,14 16,22 8,21',
  ];
  const path = shapes[index] ?? shapes.at(-1);
  const bands = index === 1 || index === 2 ? `<path d="m3 13 8 1 11-2m-19 4 9 2 9-2" stroke="${light}" stroke-opacity=".63" fill="none" stroke-width=".75"/>` : '';
  const deposits = index > 2 && index < 7 ? `<path d="m6 11 3-3 2 2-1 3zm9-2 2-4 3 4-2 2zm0 7 3-2 2 2-3 3z" fill="${light}"/>` : '';
  return `<svg class="ore-icon" viewBox="0 0 25 25" aria-hidden="true"><polygon points="${path}" fill="${main}" stroke="${dark}" stroke-width=".75"/><path d="m4 14 5-6 4-3 4 5-6 7z" fill="${light}" opacity=".72"/><path d="m4 16 7 1 6-7 5 4-3 5-4 2-8-1z" fill="${shade}"/><path d="m4 16 7 1 4 4-8-1z" fill="${dark}"/><path d="m9 8 4-3 4 5-6 7m6-7 4 3" fill="none" stroke="${light}" stroke-width=".65"/>${bands}${deposits}</svg>`;
}
