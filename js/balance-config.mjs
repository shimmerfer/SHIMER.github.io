export const config = {
  startSlots: 3, maxSlots: 30, respawn: 2550, reach: 39, attack: 780, power: 3,
  coreGate: 'gold', coreLayers: 70, droneStart: { x: 886, y: 536 },
  fieldWidth: 1000, fieldHeight: 600, rateWindow: 30000,
};

// Order defines the stack: a freshly generated deposit starts here and descends to index 0.
export const ores = [
  { id: 'stone', name: 'Камень', hp: 75, content: 10, dust: 6, weight: 64, slots: 5, unlock: 540, colors: ['#c5ccd3','#9fa9b6','#747d8e','#495464'] },
  { id: 'clay', name: 'Глина', hp: 210, content: 14, dust: 12, weight: 28, slots: 3, unlock: 770, colors: ['#f5b294','#cc765e','#ad5340','#743b3b'] },
  { id: 'sand', name: 'Песчаник', hp: 520, content: 18, dust: 24, weight: 25, slots: 3, unlock: 1140, colors: ['#f6d79d','#dda85e','#b8814a','#845c3b'] },
  { id: 'copper', name: 'Медь', hp: 1200, content: 24, dust: 48, weight: 24, slots: 2, unlock: 1640, colors: ['#ffd0a4','#d78760','#61877e','#3d5f64'] },
  { id: 'iron', name: 'Железо', hp: 2750, content: 32, dust: 90, weight: 24, slots: 2, unlock: 2330, colors: ['#d3d9e8','#8596b2','#566681','#3c435a'] },
  { id: 'silver', name: 'Серебро', hp: 6400, content: 42, dust: 175, weight: 25, slots: 2, unlock: 3230, colors: ['#f0f9ff','#a1c5d5','#7292ad','#4c637e'] },
  { id: 'gold', name: 'Золото', hp: 15200, content: 55, dust: 330, weight: 26, slots: 1, unlock: 4500, colors: ['#fff0af','#e3b448','#ae7635','#7c4c35'] },
  { id: 'crystal', name: 'Кристаллы', hp: 36000, content: 72, dust: 590, weight: 27, slots: 1, unlock: 6500, colors: ['#f0d7ff','#b083df','#8255b5','#594277'] },
  { id: 'diamond', name: 'Алмазы', hp: 86000, content: 95, dust: 1120, weight: 29, slots: 1, colors: ['#e1fff9','#79dacf','#498eaa','#356487'] },
];

export const quarryV2 = { hp: [10,30,50,100,200,390,800,1720,3800], dust: [1,3,6,11,21,39,73,137,255] };

export const globalUpgrades = [
  { id: 'power', name: 'Сила кирки', icon: 'pick', base: 4, growth: 1.52, max: 30 },
  { id: 'speed', name: 'Темп ударов', icon: 'speed', base: 15, growth: 1.60, max: 14 },
  { id: 'pierce', name: 'Пробиваемость', icon: 'layers', base: 28, growth: 1.61, max: 10 },
  { id: 'critical', name: 'Шанс крита', icon: 'target', base: 40, growth: 1.64, max: 12 },
  { id: 'critDamage', name: 'Критический урон', icon: 'bolt', base: 34, growth: 1.64, max: 14 },
  { id: 'radius', name: 'Радиус добычи', icon: 'radius', base: 64, growth: 1.65, max: 14 },
  { id: 'dust', name: 'Сбор минеральной пыли', icon: 'spark', base: 69, growth: 1.69, max: 14 },
];

export const rockUpgrades = [
  { id: 'slots', name: 'Места в карьере', icon: 'map', base: 7, growth: 1.50, max: 5 },
  { id: 'respawn', name: 'Скорость появления', icon: 'speed', base: 4, growth: 1.53, max: 5, legacyMax: 9 },
  { id: 'resist', name: 'Раскалываемость', icon: 'pick', base: 4, growth: 1.54, max: 5, legacyMax: 12 },
  { id: 'yield', name: 'Выход ресурса', icon: 'box', base: 5, growth: 1.57, max: 6, legacyMax: 12 },
  { id: 'chance', name: 'Частота верхнего слоя', icon: 'target', base: 5, growth: 1.53, max: 6, legacyMax: 12 },
  { id: 'dust', name: 'Выход минеральной пыли', icon: 'spark', base: 12, growth: 1.20, max: 120 },
  { id: 'unlock', name: 'Обнаружить следующий пласт', icon: 'layers', max: 1 },
];

export const droneUpgrades = [
  { id: 'count', name: 'Парк дронов', icon: 'drone', base: 340, growth: 1.55, max: 20 },
  { id: 'power', name: 'Импульс дрона', icon: 'bolt', base: 115, growth: 1.60, max: 23 },
  { id: 'speed', name: 'Частота импульсов', icon: 'speed', base: 155, growth: 1.76, max: 12 },
  { id: 'flight', name: 'Скорость полёта', icon: 'arrow', base: 160, growth: 1.67, max: 11 },
  { id: 'pierce', name: 'Сквозной импульс', icon: 'layers', base: 200, growth: 1.79, max: 10 },
  { id: 'yield', name: 'Точность сбора', icon: 'box', base: 260, growth: 1.79, max: 11 },
];

export const droneRoles = {
  universal: { name:'Универсальный', accent:'#9bc0bd', glow:'#d9ffdf', icon:'drone' },
  striker: { name:'Ударный', accent:'#e78d62', glow:'#ffd59a', icon:'bolt', depth:'copper', base:620, growth:1.75, max:6,
    modifiers:{ power:[1.48,.105], attackSpeed:[.87,0] } },
  runner: { name:'Скоростной', accent:'#5fcfc4', glow:'#a6fff0', icon:'speed', depth:'sand', base:480, growth:1.70, max:6,
    modifiers:{ power:[.81,0], attackSpeed:[1.30,.096], flight:[1.42,.09] } },
  borer: { name:'Пробивной', accent:'#ac93e5', glow:'#e6ceff', icon:'layers', depth:'iron', base:1120, growth:1.72, max:6,
    modifiers:{ power:[.87,.024], pierce:[.28,.074] } },
  collector: { name:'Сборщик', accent:'#84c67f', glow:'#c9ffb6', icon:'box', depth:'copper', base:690, growth:1.76, max:6,
    modifiers:{ power:[.90,0], yield:[1.68,.17], dust:[.86,0] } },
  duster: { name:'Пылевой', accent:'#efc265', glow:'#ffebaa', icon:'spark', depth:'silver', base:1800, growth:1.73, max:6,
    modifiers:{ power:[.90,0], yield:[.86,0], dust:[1.78,.205] } },
};

export const coreUpgrades = [
  { id: 'power', name: 'Мощь ядра', icon: 'pick', base: 2, growth: 1.7, max: 12 },
  { id: 'pierce', name: 'Глубокая трещина', icon: 'layers', base: 2, growth: 1.7, max: 10 },
  { id: 'yield', name: 'Память минерала', icon: 'box', base: 3, growth: 1.75, max: 12 },
  { id: 'dust', name: 'Резонанс пыли', icon: 'spark', base: 3, growth: 1.77, max: 12 },
  { id: 'respawn', name: 'Живая порода', icon: 'speed', base: 2, growth: 1.76, max: 12 },
  { id: 'drones', name: 'Эхо автоматики', icon: 'drone', base: 3, growth: 1.73, max: 12 },
  { id: 'slots', name: 'Память карьера', icon: 'map', base: 4, growth: 1.8, max: 8 },
];

export const tuning = {
  player: { powerGrowth: 1.16, powerStep: .55, speed: .18, pierce: .10, criticalBase: .035,
    critical: .035, critDamageBase: 1.75, critDamage: .22, radius: 9.5, dust: .18 },
  rocks: { pricePerDepth: .17, yield: .32, yieldCurve: .036, localDust: .16, dustCurve: .0016,
    mastery: .064, respawn: .39, resist: .38, chance: .79, newestShare: .17, legacyYield: .38 },
  drones: { powerBase: 9, powerGrowth: 1.28, interval: 1170, speed: .18, flightBase: 173, flight: .17,
    pierce: .074, pierceCap: .80, yield: .16 },
  core: { power: .21, pierce: .065, dust: .25, respawn: .18, yield: .25, dronePower: .22,
    droneSpeed: .09, dronePierce: .045, droneYield: .10 },
  rift: { base: 3, goldPerCore: 45, dustPerCore: 1500, perDepth: 2, deeperPerCore: 75, depthDiscount: 10 },
};
