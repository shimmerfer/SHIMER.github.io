import { TAU, randomFrom, polygon, line, ellipse, glow, quarryArt } from './art.mjs';

export const descentMs = 2520;

export const depths = [
  { title:'Солнечный карьер', caption:'Поверхность', stone:'#bda081', light:'#fff1cd', accent:'#e5b97d' },
  { title:'Глиняный уступ', caption:'Красные террасы', stone:'#a45948', light:'#f7c29c', accent:'#df805d',
    colors:['#925747','#63392f','#cd9074','#a96855','#804b40','#f0b89b'] },
  { title:'Каньон песчаника', caption:'Слоистый предел', stone:'#ac824f', light:'#ffdf9a', accent:'#f0b866',
    colors:['#966639','#62442d','#d5a666','#b8854a','#8e6038','#f4c783'] },
  { title:'Медная шахта', caption:'Первый подземный горизонт', stone:'#4c6660', light:'#e7ba8a', accent:'#89c2a8',
    colors:['#434b46','#262f2c','#727766','#555e51','#3d4843','#81b7a0'] },
  { title:'Железная выработка', caption:'Глубокая промзона', stone:'#575e68', light:'#ffd6a2', accent:'#eabb78',
    colors:['#3b434e','#242b33','#747d87','#575e69','#3b444c','#d6a164'] },
  { title:'Серебряный грот', caption:'Холодные своды', stone:'#405974', light:'#c7e9ff', accent:'#9fcbf0',
    colors:['#304762','#192a3f','#677f98','#4e637d','#344962','#9acde8'] },
  { title:'Золотые жилы', caption:'Пещера тёплого света', stone:'#63513b', light:'#ffe29e', accent:'#f2bb5c',
    colors:['#4c3a2d','#2d2726','#8c7555','#6b583e','#49382e','#e1aa56'] },
  { title:'Кристальные своды', caption:'Светящийся горизонт', stone:'#535078', light:'#ebc4ff', accent:'#c29af7',
    colors:['#3a355a','#24233f','#6c618d','#554973','#3d345c','#bd96f4'] },
  { title:'Алмазный разлом', caption:'Глубинный свод', stone:'#385a68', light:'#c2fff4', accent:'#79e2d6',
    colors:['#2d4b52','#172e39','#567e88','#406570','#2a4b56','#82e7e0'] },
];

const caveRim = [
  [42,236],[80,166],[133,121],[207,84],[303,66],[423,55],[525,63],[663,72],[768,78],[856,111],[914,163],
  [954,243],[954,338],[923,418],[865,483],[770,532],[649,551],[518,566],[380,568],[251,546],[150,503],[84,448],[51,363],[42,306],
];

const blend = (a,b,t) => a+(b-a)*t;
const ease = (low,high,t) => {
  const progress = Math.max(0,Math.min(1,(t-low)/(high-low)));
  return progress*progress*(3-2*progress);
};

function gradient(ctx, colors, x=1000, y=600) {
  const fill = ctx.createLinearGradient(0,0,x,y);
  colors.forEach((color,index)=>fill.addColorStop(index/(colors.length-1),color));
  return fill;
}

function rimAt(scale, offset, variant) {
  return caveRim.map(([x,y],index)=>[
    500+(x-500)*scale+Math.sin(index*3.1+variant)*9,
    304+(y-304)*scale+offset+Math.cos(index*2.7+variant)*5,
  ]);
}

function wall(ctx, outer, inner, profile, rand) {
  const [stone,dark,high,middle,low,vein] = profile.colors;
  for (let i=0;i<outer.length;i++) {
    const j=(i+1)%outer.length, a=outer[i], b=outer[j], c=inner[j], d=inner[i];
    const lit = i>12 && i<22;
    polygon(ctx,[a,b,c,d],lit?middle:stone);
    polygon(ctx,[a,b,c],i%4===0?dark:lit?high:low);
    polygon(ctx,[a,d,[blend(d[0],c[0],.26),blend(d[1],c[1],.26)]],`${high}90`);
    const z=.2+rand()*.45;
    line(ctx,[[blend(a[0],d[0],z),blend(a[1],d[1],z)],[blend(b[0],c[0],.71),blend(b[1],c[1],.71)]],i%3===0?`${vein}64`:`${dark}97`,1.3);
  }
  polygon(ctx,inner,null,`${high}80`,1.15);
}

function surfaceDetails(ctx,index,profile,rand) {
  const dark = profile.colors[1], bright = profile.colors.at(-1);
  if (index === 1) {
    const ravine = [[1,91],[119,156],[166,177],[195,231],[210,202],[184,145],[111,102],[47,50]];
    polygon(ctx,ravine,'#71392f96','#f2a48375',1.8);
    for (let i=0;i<6;i++) {
      const step=i*13;
      line(ctx,[[7,84+step],[104,137+step],[154,156+step],[176,184+step]],i%2?'#eea17a96':'#6d38306e',2);
    }
    glow(ctx,280,128,290,173,`${profile.light}69`);
  } else {
    for (let i=0;i<13;i++) {
      const y=77+i*31, side=i%2?1:-1;
      const start=side===1?1010:-10, end=start-side*(115+rand()*123);
      line(ctx,[[start,y],[blend(start,end,.55),y+9],[end,y+35],[end-side*80,y+27]],`${bright}70`,i%3===0?3.5:1.55);
      line(ctx,[[start,y+5],[blend(start,end,.55),y+14],[end,y+40],[end-side*80,y+32]],`${dark}79`,1.4);
    }
    glow(ctx,581,158,419,299,`${profile.light}75`);
  }
}

function rails(ctx, path, color) {
  line(ctx,path,'#18232696',33);
  for (let i=0;i<path.length-1;i++) {
    const [x,y]=path[i], [u,v]=path[i+1];
    const length=Math.hypot(u-x,v-y), dx=(u-x)/length, dy=(v-y)/length;
    for (let step=7;step<length;step+=18) {
      const a=x+dx*step, b=y+dy*step;
      line(ctx,[[a-dy*12,b+dx*12],[a+dy*12,b-dx*12]],color,4);
    }
  }
  for (const shift of [-6,6]) line(ctx,path.map(([x,y])=>[x,y+shift]),'#b4ad9a9c',1.8);
}

function mineDetails(ctx,index,profile) {
  const path = index===3 ? [[-40,210],[112,159],[226,123],[355,99],[498,63]] : [[-35,521],[117,506],[245,543],[404,565],[781,563],[1030,491]];
  rails(ctx,path,index===3?'#816747':'#777a71');
  const supports = index===3 ? [[69,119],[196,101],[832,111],[922,301]] : [[89,120],[264,70],[754,80],[907,127]];
  for (const [x,y] of supports) {
    polygon(ctx,[[x-3,y],[x+54,y-4],[x+50,y+25],[x+26,y+72],[x+1,y+54]],'#191d237d');
    const beam = index===3?'#a1845e':'#8c969d';
    line(ctx,[[x,y+38],[x+2,y-2],[x+40,y-9],[x+45,y+25]],beam,7.5);
    line(ctx,[[x+2,y+7],[x+12,y-3]],'#e5cda9',2);
    glow(ctx,x+23,y+12,112,83,`${profile.light}54`);
    polygon(ctx,[[x+18,y+3],[x+30,y+1],[x+28,y+9],[x+17,y+11]],profile.light);
  }
  if (index===4) {
    const platform=[[760,546],[921,511],[963,531],[793,580]];
    polygon(ctx,platform,'#364c55','#a0a9a2');
    line(ctx,[[767,547],[799,569],[956,530]],'#ecc57a',4);
    for (let i=0;i<11;i++) line(ctx,[[805+i*12,569-i*3.3],[804+i*12,562-i*3.3]],'#5a513f',3);
  }
}

function seam(ctx,x,y,side,profile,rand,thickness) {
  const points=[[x,y]];
  for (let i=1;i<=5;i++) {
    const [a,b]=points.at(-1);
    points.push([a+side*(14+rand()*26),b+rand()*34-17]);
  }
  line(ctx,points,`${profile.accent}29`,thickness*4.4);
  line(ctx,points,`${profile.accent}bb`,thickness);
  line(ctx,points.map(([a,b])=>[a,b-1]),`${profile.light}d0`,.9);
  for (let i=1;i<points.length-1;i++) {
    const [a,b]=points[i], height=8+rand()*23;
    line(ctx,[[a,b],[a+side*7,b-height],[a+side*24,b-height-6]],`${profile.accent}78`,.85);
  }
}

function spires(ctx,x,y,size,profile,rand) {
  glow(ctx,x,y-6,75*size,52*size,`${profile.accent}66`);
  for (let i=0;i<5;i++) {
    const a=x+(i-2)*12*size, h=(26+rand()*43)*size, width=(6+rand()*7)*size;
    const tip=[a+(i-2)*8*size,y-h], left=[a-width,y-h*.51], right=[a+width,y-h*.51], foot=[a+width*.69,y];
    polygon(ctx,[[a-width*.6,y],left,tip,right,foot],profile.accent,`${profile.light}a8`,.75);
    polygon(ctx,[tip,left,[a,y-h*.57]],profile.light);
    polygon(ctx,[tip,right,foot,[a,y-h*.57]],`${profile.colors[3]}bd`);
    line(ctx,[tip,[a,y-h*.57],[a-1,y]],'#effff3a4',.9);
  }
}

function caveDetails(ctx,index,profile,rand) {
  if (index===5) {
    for (const [x,y,r] of [[104,143,110],[803,115,142],[123,471,99],[746,506,135]]) {
      polygon(ctx,[[x-r*.66,y],[x-r*.19,y-r*.27],[x+r*.62,y-r*.11],[x+r*.55,y+r*.24],[x+r*.22,y+r*.32]],
        '#a6d9fc21','#b4daf445',1.15);
      glow(ctx,x,y,r,r*.44,`${profile.light}43`);
      seam(ctx,x-44,y,-1,profile,rand,1.3);
    }
  }
  if (index===6 || index===3) {
    for (const [x,y,side] of [[87,190,1],[851,107,-1],[893,414,-1],[115,486,1],[591,541,1]]) {
      glow(ctx,x,y,180,83,`${profile.accent}5a`);
      seam(ctx,x,y,side,profile,rand,index===6?3.25:1.8);
    }
  }
  if (index>=7) {
    const groups = index===7 ? [[53,229,1.3],[829,118,1.1],[930,396,.95],[147,526,1],[661,568,.8]]
      : [[72,135,1.1],[919,155,.97],[937,436,.9],[102,471,1.24],[448,553,.8],[836,527,.74]];
    for (const [x,y,size] of groups) spires(ctx,x,y,size,profile,rand);
    if (index===8) {
      for (const [x,y] of [[239,10],[779,0],[900,85]]) {
        polygon(ctx,[[x-19,y],[x+13,y],[x-76,y+530],[x-225,y+467]],'#9affe922');
        glow(ctx,x-112,y+391,234,103,'#b1ffed55');
      }
    }
  }
}

export function depthArt(ctx,index) {
  if (!index) {
    quarryArt(ctx);
    return;
  }
  const profile = depths[index];
  const [stone,dark,high,middle,low,vein] = profile.colors;
  const rand = randomFrom(82079+index*7189);
  ctx.fillStyle=gradient(ctx,[stone,dark]);
  ctx.fillRect(0,0,1000,600);
  const outer=rimAt(1.34,-41,index), step=rimAt(1.2,-26,index), ledge=rimAt(1.06,-13,index), floor=rimAt(1.02,6,index);
  wall(ctx,outer,step,profile,rand);
  wall(ctx,step,ledge,profile,rand);
  wall(ctx,ledge,floor,profile,rand);
  polygon(ctx,floor,gradient(ctx,[high,middle,low]),`${vein}56`,.9);
  glow(ctx,507,301,560,327,`${profile.light}${index<=2?'56':'26'}`);
  glow(ctx,304,193,294,194,`${profile.accent}3e`);
  ctx.save();
  for (let i=0;i<790;i++) {
    const x=rand()*1000,y=rand()*600,s=rand()**3*16+.6;
    polygon(ctx,[[x,y],[x+s*.43,y-s*.21],[x+s,y],[x+s*.35,y+s*.17]],i%3===0?`${high}55`:i%3===1?`${dark}37`:`${vein}43`);
  }
  for (let i=0;i<20;i++) {
    const x=rand()*1100-50,y=rand()*630-24,w=30+rand()*160;
    line(ctx,[[x,y],[x+w*.43,y-9],[x+w*.57,y+2],[x+w,y-2]],`${dark}35`,.95);
  }
  if (index<=2) surfaceDetails(ctx,index,profile,rand);
  if (index===3 || index===4) mineDetails(ctx,index,profile);
  if (index===3 || index>=5) caveDetails(ctx,index,profile,rand);
  ctx.restore();
}

export function depthPassage(ctx, width, height, progress, from, to, motes) {
  const curtain=ease(.10,.30,progress)*(1-ease(.73,.96,progress));
  if (curtain<=0) return;
  const opening=ease(.20,.72,progress), seamX=width*(.50+.035*Math.sin(progress*8));
  const rand=randomFrom(86021+to*9);
  const start=depths[from], finish=depths[to];
  ctx.save();
  ctx.globalAlpha=curtain;
  ctx.fillStyle='#100f19';
  ctx.fillRect(0,0,width,height);
  glow(ctx,seamX,height*.55,width*.44,height*.56,`${finish.accent}86`);
  // Parallax rings are the exposed strata inside the split, not extra backgrounds.
  for (let depth=0;depth<8;depth++) {
    const radius=((depth/8+progress*1.72)%1)**1.5;
    const cross=Array.from({length:15},(_,index)=>{
      const angle=index/14*TAU;
      return [seamX+Math.cos(angle)*radius*width*.73,height*.52+Math.sin(angle)*radius*height*.74];
    });
    line(ctx,cross,depth%2?`${start.stone}b0`:`${finish.stone}d0`,2+radius*26);
    line(ctx,cross,`${finish.light}69`,1+radius*1.7);
  }
  for (const side of [-1,1]) {
    const edgeX=side===-1?-40:width+40;
    const split=Array.from({length:10},(_,i)=>[
      seamX+side*(width*(.018+opening*.64)+rand()*width*.035),
      (i-1)*height/7.7,
    ]);
    polygon(ctx,[[edgeX,-height],...split,[edgeX,height*2]],side===-1?start.stone:finish.stone);
    for (let i=0;i<split.length-1;i++) {
      const [x,y]=split[i], [b,c]=split[i+1], shade=i%2?'#1013228a':`${finish.light}69`;
      polygon(ctx,[[edgeX,y+17],[x,y],[b,c],[edgeX,c+30]],shade);
      line(ctx,[[edgeX,y+17],[x,y]],`${start.light}96`,1.4);
      line(ctx,[[x,y],[b,c]],`${finish.light}af`,1.6);
    }
  }
  for (const mote of motes) {
    const speed=.7+mote.phase*.2, t=(mote.y+progress*speed)%1;
    const sx=(mote.x-.5)*(.34+t);
    const x=seamX+sx*width, y=height*(1.09-t*1.27), size=mote.size*(1+t*2.1);
    if (Math.abs(sx)>opening*.68+.07) continue;
    polygon(ctx,[[x-size,y],[x+size*.22,y-size*.83],[x+size,y],[x+size*.43,y+size]],
      `${mote.phase>2.8?finish.light:start.light}b7`);
  }
  ctx.restore();
}
