import {
  branches, branchProgress, config, coreIndex, distribution, droneRoles, droneStats, layerDustMultiplier, layerYield,
  mastery, mineralYield, ores, playerStats, prospect, quote, quoteSpecialty, resourceMultiplier, respawnMs,
  specializedStats, tuning, vulnerability,
} from './economy.mjs';
import { oreIcon } from './art.mjs';
import { depths } from './depth-art.mjs';

const iconPath = name => `./assets/icons.svg#${name}`;
const icon = name => `<svg aria-hidden="true"><use href="${iconPath(name)}"/></svg>`;
const integer = new Intl.NumberFormat('ru-RU');
const decimal = new Intl.NumberFormat('ru-RU',{ maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('ru-RU',{ notation: 'compact', maximumFractionDigits: 1 });
const quantity = new Intl.NumberFormat('ru-RU',{ minimumFractionDigits:1, maximumFractionDigits:2 });
const compactQuantity = new Intl.NumberFormat('ru-RU',{ notation:'compact', minimumFractionDigits:1, maximumFractionDigits:1 });
const n = value => integer.format(value);
const dec = value => decimal.format(value);
const brief = value => value < 10000 ? n(value) : compact.format(value);
const walletText = value => value < 10000 ? quantity.format(value) : compactQuantity.format(value);
const pct = value => `${dec(value * 100)}%`;
const x = value => `×${dec(value)}`;
const sec = value => `${dec(value / 1000)} с`;
const total = values => values.reduce((sum,value)=>sum+value,0);
const assign = (node,text) => { if (node.textContent !== text) node.textContent = text; };
const currency = (group,index) => group === 'rocks' ? oreIcon(index) : icon(group === 'core' ? 'core' : 'spark');
const playerLookups = {
  power: s => `${n(s.power)} урона`,
  speed: s => `${dec(1000/s.interval)} уд/с`,
  pierce: s => pct(s.pierce),
  critical: s => pct(s.critical),
  critDamage: s => x(s.critDamage),
  radius: s => `${dec(s.radius)} ед.`,
  dust: s => x(s.dust),
};
const droneLookups = {
  count: s => n(s.count),
  power: s => `${n(s.power)} урона`,
  speed: s => `${dec(1000/s.interval)} уд/с`,
  flight: s => `${dec(s.flight)} ед/с`,
  pierce: s => pct(s.pierce),
  yield: s => `${x(s.yield)} ресурсы и пыль`,
};

const roleMetrics = {
  universal: [['Урон',stats=>dec(stats.power)],['Темп',stats=>`${dec(1000/stats.interval)} уд/с`]],
  striker: [['Урон',stats=>dec(stats.power)],['Темп',stats=>`${dec(1000/stats.interval)} уд/с`]],
  runner: [['Темп',stats=>`${dec(1000/stats.interval)} уд/с`],['Полёт',stats=>`${dec(stats.flight)} ед/с`],['Урон',stats=>dec(stats.power)]],
  borer: [['Пробой',stats=>pct(stats.pierce)],['Урон',stats=>dec(stats.power)]],
  collector: [['Ресурс',stats=>x(stats.yield)],['Пыль',stats=>x(stats.dust)],['Урон',stats=>dec(stats.power)]],
  duster: [['Пыль',stats=>x(stats.dust)],['Ресурс',stats=>x(stats.yield)],['Урон',stats=>dec(stats.power)]],
};

function describeRole(id, current, next = current) {
  return roleMetrics[id].map(([label,format])=>{
    const from = format(current), to = format(next);
    return `${label}: ${from}${from === to ? '' : ` → ${to}`}`;
  }).join(' · ');
}

function percentageLabels(probabilities) {
  const scaled = probabilities.map(chance=>chance*1000);
  const parts = scaled.map(Math.floor);
  const order = scaled.map((value,index)=>[index,value-parts[index]]).sort((a,b)=>b[1]-a[1]);
  for (let i=0, left=1000-total(parts); i<left; i++) parts[order[i][0]]++;
  return parts.map(part=>`${dec(part/10)}%`);
}

function effect(state, branch, id, index, level) {
  const levels = branch === 'rocks' ? state.rocks[index] : state[branch];
  if (branch === 'player' || branch === 'drones') {
    const stats = branch === 'player' ? playerStats : droneStats;
    const show = (branch === 'player' ? playerLookups : droneLookups)[id];
    return `${show(stats(levels,state.core))} → ${show(stats({ ...levels,[id]:level+1 },state.core))}`;
  }
  if (branch === 'rocks') {
    if (id === 'unlock') return `Открывает: ${ores[index+1].name.toLowerCase()}`;
    if (id === 'resist') {
      const power = playerStats(state.player,state.core).power;
      return `${x(vulnerability(level))} → ${x(vulnerability(level+1))} · ${dec(power*vulnerability(level))} → ${dec(power*vulnerability(level+1))} HP за удар`;
    }
    if (id === 'slots') {
      const count = state.field.length;
      return `${n(count)} → ${n(Math.min(config.maxSlots,count+1))} мест в карьере`;
    }
    const show = {
      respawn: value => sec(respawnMs(value,state.core)),
      yield: value => x(mineralYield({ ...levels,yield:value },state.core)),
      chance: value => percentageLabels(distribution(state,index,value))[index],
      dust: value => `${dec(ores[index].dust * layerDustMultiplier(value))} ✦`,
    }[id];
    return `${show(level)} → ${show(level+1)}`;
  }
  const core = { ...levels,[id]:level+1 };
  if (id === 'slots') return '+1 стартовое место';
  if (id === 'respawn') return `${sec(respawnMs(0,levels))} → ${sec(respawnMs(0,core))} на старте`;
  if (id === 'yield') return `${x(resourceMultiplier(0,levels))} → ${x(resourceMultiplier(0,core))}`;
  if (id === 'drones') {
    return `${droneStats(state.drones,levels).power} → ${droneStats(state.drones,core).power} урона, темп и сбор`;
  }
  const baseline = Object.fromEntries(branches.player.map(({id: key})=>[key,0]));
  const show = playerLookups[id];
  return `${show(playerStats(baseline,levels))} → ${show(playerStats(baseline,core))} на старте`;
}

const titles = {
  player: 'КИРКА И ОСНАЩЕНИЕ',
  rocks: 'ГЕОЛОГИЧЕСКАЯ ВЕТКА',
  drones: 'УПРАВЛЕНИЕ ФЛОТОМ',
  core: 'ПОСТОЯННЫЕ УЛУЧШЕНИЯ',
};

export class Interface {
  constructor(game, handlers) {
    this.game = game;
    this.handlers = handlers;
    this.dom = Object.fromEntries([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
    this.tab = 'player';
    this.droneView = 'upgrades';
    this.ore = 0;
    this.mobile = matchMedia('(max-width: 860px)');
    this.touch = matchMedia('(pointer: coarse)');
    this.buildBalances();
    this.selectTab('player');
    this.bind();
    this.settings();
    this.render();
    this.rates();
    this.help();
  }

  buildBalances() {
    const card = (tag, style, image, name, rate, extras = '') => `<${tag} class="balance ${style}" ${extras}><span class="balance-symbol">${image}</span><span class="balance-text"><small>${name}</small><strong>0</strong><em>${rate}</em></span></${tag}>`;
    this.dom.balances.innerHTML = card('div','balance-dust',icon('spark'),'Мин. пыль','+0/мин','title="Минеральная пыль · добыча за последние 30 секунд"')
      + card('button','balance-core',icon('core'),'Осколки','ЯДРО','type="button" data-core title="Осколки ядра · престиж"')
      + ores.map((ore,index)=>card('button','balance-ore',oreIcon(index),ore.name,'+0/мин',`type="button" data-hud="${index}"`)).join('');
    this.balances = [...this.dom.balances.children];
  }

  bind() {
    const { dom, game } = this;
    const tabs = [...document.querySelectorAll('[data-tab]')];
    tabs.forEach((button,index)=>{
      button.addEventListener('click',()=>this.selectTab(button.dataset.tab));
      button.addEventListener('keydown',event=>{
        const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
        if (!step) return;
        event.preventDefault();
        const next = tabs[(index+step+tabs.length)%tabs.length];
        this.selectTab(next.dataset.tab);
        next.focus();
      });
    });
    dom.balances.addEventListener('click', event=>{
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-core')) this.selectTab('core');
      else this.selectTab('rocks',Number(button.dataset.hud));
      this.openDrawer();
    });
    dom.workshop.addEventListener('click', event=>{
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.buy) {
        game.buy(this.tab,button.dataset.buy,this.ore);
        this.render();
      } else if (button.dataset.droneView) {
        this.droneView = button.dataset.droneView;
        this.selectTab('drones');
        dom['shop-context'].querySelector(`[data-drone-view="${this.droneView}"]`).focus();
      } else if (button.dataset.train) {
        game.trainSpecialty(button.dataset.train);
        this.render();
      } else if (button.dataset.transfer) {
        const type = button.dataset.type;
        if (button.dataset.transfer === 'add') game.transferDrone('universal',type);
        else game.transferDrone(type,'universal');
        this.render();
      } else if (button.dataset.ore) {
        const index = Number(button.dataset.ore);
        this.selectTab('rocks',index);
        dom['shop-context'].querySelector(`[data-ore="${index}"]`)?.focus();
      } else if (button.matches('[data-rift]')) this.confirmRift();
    });
    dom.workshop.addEventListener('change',event=>{
      if (event.target.id === 'drone-priority') game.setPriority(Number(event.target.value));
    });
    dom.objective.addEventListener('click',()=>{
      if (game.state.unlocked < ores.length-1 && !prospect(game.state).ready) this.selectTab('rocks',game.state.unlocked);
      else this.selectTab('core');
      this.openDrawer();
    });
    dom['open-drawer'].addEventListener('click',()=>this.openDrawer());
    dom['close-drawer'].addEventListener('click',()=>dom['mobile-drawer'].close());
    dom['skip-descent'].addEventListener('click',()=>this.handlers.skipDescent());
    dom['mobile-drawer'].addEventListener('close',()=>dom['workshop-anchor'].append(dom.workshop));
    this.mobile.addEventListener('change',()=>{ if (dom['mobile-drawer'].open) dom['mobile-drawer'].close(); });
    this.touch.addEventListener('change',()=>this.help());
    dom.settings.addEventListener('click',()=>this.openModal(dom['settings-dialog']));
    dom['reset-request'].addEventListener('click',()=>{
      dom['settings-dialog'].close();
      this.openModal(dom['reset-dialog']);
    });
    for (const button of document.querySelectorAll('.close-modal')) button.addEventListener('click',()=>button.closest('dialog').close());
    dom['reset-confirm'].addEventListener('click',()=>{
      dom['reset-dialog'].close();
      game.reset();
    });
    dom['rift-confirm'].addEventListener('click',()=>{
      dom['rift-dialog'].close();
      game.rift();
    });
    dom.mute.addEventListener('click',()=>this.updateSetting('muted',!game.state.settings.muted));
    dom['sound-toggle'].addEventListener('change',event=>this.updateSetting('muted',event.currentTarget.checked));
    dom.volume.addEventListener('input',event=>this.updateSetting('volume',Number(event.currentTarget.value)));
    for (const key of ['particles','shake']) dom[key].addEventListener('change',event=>this.updateSetting(key,event.currentTarget.checked));
  }

  openModal(dialog) {
    this.handlers.clearAim();
    dialog.showModal();
  }

  openDrawer() {
    if (!this.mobile.matches || this.dom['mobile-drawer'].open) return;
    const drawer = this.dom['mobile-drawer'];
    drawer.append(this.dom.workshop);
    this.openModal(drawer);
  }

  confirmRift() {
    const goal = prospect(this.game.state);
    if (!goal.ready) return;
    assign(this.dom['rift-reward'],`+${n(goal.reward)}`);
    this.openModal(this.dom['rift-dialog']);
  }

  help() {
    assign(this.dom['help-text'],this.touch.matches ? 'Удерживайте и ведите палец' : 'Наведите курсор · удары автоматические');
    assign(this.dom['field-intro'].querySelector('strong'),this.touch.matches ? 'Удерживайте палец на породе' : 'Наведите кирку на породу');
  }

  updateSetting(key,value) {
    this.game.state.settings[key] = value;
    this.settings();
    this.handlers.settings();
  }

  settings() {
    const { dom } = this;
    const { volume, muted, particles, shake } = this.game.state.settings;
    dom.volume.value = volume;
    assign(dom['volume-value'],`${volume}%`);
    dom['sound-toggle'].checked = muted;
    dom.particles.checked = particles;
    dom.shake.checked = shake;
    dom.mute.setAttribute('aria-label', muted ? 'Включить звук' : 'Отключить звук');
    dom.mute.setAttribute('aria-pressed',String(muted));
    dom['sound-icon'].setAttribute('href',iconPath(muted ? 'mute' : 'sound'));
  }

  selectTab(tab, index = this.ore) {
    this.tab = tab;
    this.ore = Math.min(index,this.game.state.unlocked);
    const { dom } = this;
    for (const button of document.querySelectorAll('[data-tab]')) {
      const current = button.dataset.tab === tab;
      button.setAttribute('aria-selected',String(current));
      button.tabIndex = current ? 0 : -1;
    }
    dom['shop-content'].setAttribute('aria-labelledby',`tab-${tab}`);
    dom['shop-content'].dataset.branch = tab;
    this.buildShop();
    this.shop();
    dom['shop-content'].scrollTop = 0;
  }

  buildShop() {
    const { tab, ore, dom } = this;
    const orePicker = `<div class="ore-picker" aria-label="Выбрать ветку породы">${ores.map((entry,index)=>
      `<button type="button" data-ore="${index}" aria-label="${entry.name}">${oreIcon(index)}</button>`).join('')}</div>
      <div class="context-cards"><span><small>ПРОЧНОСТЬ СЛОЯ</small><strong id="rock-hp-label"></strong></span><span><small>ШАНС ВЕРХНЕГО</small><strong id="rock-weight-label"></strong></span><span class="layer-content"><small>ДОБЫЧА С ПОЛНОГО СЛОЯ КИРКОЙ</small><strong id="rock-content-label"></strong></span></div>
      <div class="mastery"><div><strong id="mastery-progress"></strong><span id="mastery-bonus"></span></div><p>Каждый уровень мест, восстановления, раскалываемости или частоты добавляет ${dec(100*tuning.rocks.mastery)} п. п. к бонусу добычи слоя.</p></div>`;
    const team = tab === 'drones' && this.droneView === 'crew';
    const drone = `<label class="field-select">Приоритет добычи<select id="drone-priority"></select></label>
      <div class="drone-views" aria-label="Управление дронами">
      <button type="button" data-drone-view="upgrades" aria-pressed="${!team}">Улучшения</button>
      <button type="button" data-drone-view="crew" aria-pressed="${team}">Команда</button></div>
      <p>${team ? 'Плюс назначает универсального дрона в роль, минус возвращает его. Переводы бесплатны.' : 'Общие улучшения действуют на весь флот, включая специалистов.'}</p>`;
    const rift = `<div class="rift-card"><strong>Разлом глубин</strong><p id="rift-goal"></p><p id="rift-stat"></p><button class="compact-amber" type="button" data-rift>Подготовить разлом</button></div>`;
    const note = '<p>Улучшения действуют на все породы карьера.</p>';
    dom['shop-context'].innerHTML = `<div class="context-head"><span><i></i>${titles[tab]}</span><span class="context-balance">${currency(tab,ore)}<b></b></span></div>`
      + ({ player:note,rocks:orePicker,drones:drone,core:rift })[tab];
    dom['shop-list'].innerHTML = team ? this.crewCards() : branches[tab].map(spec=>{
      if (!quote(this.game.state,tab,spec.id,ore)) return '';
      return `<button type="button" class="upgrade" data-buy="${spec.id}">
        <span class="upgrade-icon">${icon(spec.icon)}</span>
        <span class="upgrade-copy"><strong>${spec.name}</strong><small></small><em></em></span>
        <span class="price">${currency(tab,ore)}<span></span></span>
      </button>`;
    }).join('');
    this.upgradeRows = [...dom['shop-list'].querySelectorAll('[data-buy]')].map(button=>({
      button, desc:button.querySelector('small'), level:button.querySelector('em'), price:button.querySelector('.price span'),
    }));
    this.context = dom['shop-context'];
    this.orePicker = [...this.context.querySelectorAll('[data-ore]')];
    this.priority = this.context.querySelector('select');
    this.priorityCount = -1;
    this.crewRows = [...dom['shop-list'].querySelectorAll('[data-role]')].map(card=>({
      card,id:card.dataset.role,count:card.querySelector('.role-count'),stats:card.querySelector('.role-stats'),
      add:card.querySelector('[data-transfer="add"]'),remove:card.querySelector('[data-transfer="remove"]'),
      train:card.querySelector('[data-train]'),rank:card.querySelector('.role-rank'),
    }));
  }

  crewCards() {
    return Object.entries(droneRoles).map(([id,role])=>{
      const controls = id === 'universal' ? '' : `<div class="crew-controls">
        <button type="button" class="crew-adjust" data-transfer="remove" data-type="${id}" aria-label="Вернуть дрона из роли «${role.name}»">−</button>
        <button type="button" class="crew-adjust" data-transfer="add" data-type="${id}" aria-label="Назначить дрона в роль «${role.name}»">+</button>
        <button type="button" data-train="${id}" class="price crew-train">${icon('spark')}<span></span></button></div>`;
      return `<article data-role="${id}" class="crew-card" style="--role-color:${role.accent}">
        <div class="crew-heading"><span class="crew-icon">${icon(role.icon)}</span><strong>${role.name}</strong><b class="role-count"></b></div>
        <p class="role-stats"></p><small class="role-rank"></small>${controls}</article>`;
    }).join('');
  }

  renderCrew() {
    const { state,rig } = this.game;
    const assigned = {};
    for (const id of state.crew) assigned[id] = (assigned[id] ?? 0)+1;
    for (const row of this.crewRows) {
      const {id,card,count,stats,rank,add,remove,train} = row;
      assign(count,n(assigned[id] ?? 0));
      const offer = quoteSpecialty(state,id);
      if (!offer) {
        assign(stats,describeRole(id,rig));
        assign(rank,'Готовы к назначению');
        continue;
      }
      const trained = offer.level > 0;
      const current = specializedStats(rig,id,offer.level);
      const upgraded = specializedStats(rig,id,Math.min(offer.role.max,offer.level+1));
      assign(stats,describeRole(id,trained ? current : upgraded,upgraded));
      assign(rank,`${trained ? `Ур. ${offer.level} / ${offer.role.max}` : 'Не открыто'}${offer.blocked ? ` · ${offer.blocked}` : ''}`);
      card.classList.toggle('role-locked',!trained);
      add.disabled = !trained || !assigned.universal;
      remove.disabled = !assigned[id];
      train.disabled = !offer.allowed;
      train.classList.toggle('ready',offer.allowed);
      const action = offer.capped ? 'Макс.' : trained ? 'Улучшить' : 'Открыть';
      assign(train.querySelector('span'),offer.capped ? action : `${action} · ${brief(offer.price)}`);
      train.setAttribute('aria-label',`${action} «${offer.role.name}»${offer.capped ? '' : ` за ${n(offer.price)} пыли`}`);
    }
  }

  render() {
    const { state, player } = this.game;
    const counts = [state.dust,state.cores,...state.stock];
    this.balances.forEach((card,index)=>{
      assign(card.querySelector('strong'),index === 1 ? brief(counts[index]) : walletText(counts[index]));
      if (index < 2) return;
      const locked = index-2 > state.unlocked;
      if (card.hidden !== locked) card.hidden = locked;
      if (!locked) card.title = `${ores[index-2].name} · ${quantity.format(counts[index])} ед.`;
    });
    if (this.visibleOres !== state.unlocked+1) {
      this.visibleOres = state.unlocked+1;
      this.dom.balances.style.setProperty('--open-ores',this.visibleOres);
    }
    assign(this.dom['depth-label'],`ГОРИЗОНТ ${String(state.unlocked+1).padStart(2,'0')} / ${String(ores.length).padStart(2,'0')}`);
    assign(this.dom['depth-title'],depths[state.unlocked].title);
    assign(this.dom['site-count'],n(state.field.length));
    assign(this.dom['fleet-count'],n(state.drones.count));
    assign(this.dom['stat-power'],n(player.power));
    assign(this.dom['stat-speed'],dec(1000/player.interval));
    assign(this.dom['stat-pierce'],pct(player.pierce));
    assign(this.dom['run-no'],String(state.lifetime.rifts+1).padStart(2,'0'));
    assign(this.dom.journal,`ЖУРНАЛ СМЕНЫ · СЛОЁВ: ${n(total(state.run.mined))}`);
    this.objective();
    this.shop();
  }

  shop() {
    const { state } = this.game;
    const { tab, ore, context } = this;
    const balance = tab === 'rocks' ? state.stock[ore] : tab === 'core' ? state.cores : state.dust;
    assign(context.querySelector('.context-balance b'),tab === 'core' ? brief(balance) : walletText(balance));
    for (const {button,desc,level,price} of this.upgradeRows) {
      const id = button.dataset.buy;
      const offer = quote(state,tab,id,ore);
      const cappedLabel = id === 'unlock' ? 'Пласт открыт'
        : offer.level < offer.max ? 'Достигнут предел общего пробоя' : 'Максимальный уровень';
      const label = offer.capped ? cappedLabel
        : offer.blocked || effect(state,tab,id,ore,offer.level);
      button.disabled = !offer.allowed;
      button.classList.toggle('ready',offer.allowed);
      assign(desc,label);
      assign(level,`УР. ${Math.min(offer.level,offer.max)} / ${offer.max}`);
      assign(price,offer.capped ? 'МАКС' : brief(offer.price));
      const legacy = offer.level > offer.max ? ` · прежний уровень ${offer.level}` : '';
      button.title = `${offer.spec.name} · ${label}${offer.capped ? legacy : ` · ${n(offer.price)}`}`;
    }
    if (tab === 'rocks') {
      const odds = percentageLabels(this.game.probabilities);
      for (const [index,button] of this.orePicker.entries()) {
        const locked = index > state.unlocked;
        button.disabled = locked;
        button.title = `${ores[index].name} · ${locked ? 'закрыто' : odds[index]}`;
        button.setAttribute('aria-pressed',String(index === ore));
      }
      assign(context.querySelector('#rock-hp-label'),n(ores[ore].hp));
      assign(context.querySelector('#rock-weight-label'),odds[ore]);
      const contents = layerYield(state,ore);
      assign(context.querySelector('#rock-content-label'),`${quantity.format(contents.amount)} ед. · ${quantity.format(contents.dust*this.game.player.dust)} ✦`);
      const {current,max} = branchProgress(ore,state.rocks[ore]);
      assign(context.querySelector('#mastery-progress'),`Основная ветка · ${Math.round(100*current/max)}%`);
      assign(context.querySelector('#mastery-bonus'),x(mastery(state.rocks[ore])));
    }
    if (this.priority) {
      if (this.priorityCount !== state.unlocked) {
        this.priorityCount = state.unlocked;
        this.priority.innerHTML = '<option value="-1">Ближайшая порода</option>' + ores.slice(0,state.unlocked+1)
          .map(({name},index)=>`<option value="${index}">${name}</option>`).join('');
      }
      if (Number(this.priority.value) !== state.priority) this.priority.value = state.priority;
    }
    if (this.crewRows.length) this.renderCrew();
    if (tab === 'core') {
      const goal = prospect(state);
      assign(context.querySelector('#rift-goal'),goal.ready ? `Награда за текущую смену: +${n(goal.reward)} осколков ядра.` : `Добыто золотых слоёв: ${n(goal.gold)} / ${n(goal.target)}.`);
      assign(context.querySelector('#rift-stat'),`Всего разломов: ${n(state.lifetime.rifts)} · слоёв: ${n(total(state.lifetime.mined))}.`);
      context.querySelector('[data-rift]').disabled = !goal.ready;
      if (this.dom['rift-dialog'].open) assign(this.dom['rift-reward'],`+${n(goal.reward)}`);
    }
  }

  objective() {
    const { state } = this.game;
    const goal = prospect(state);
    const next = goal.ready ? null : ores[state.unlocked+1];
    const current = next ? state.stock[state.unlocked] : goal.gold;
    const target = next ? ores[state.unlocked].unlock : goal.target;
    assign(this.dom['objective-label'],next ? 'СЛЕДУЮЩИЙ ПЛАСТ' : 'РАЗЛОМ ГЛУБИН');
    assign(this.dom['objective-name'],next?.name ?? (goal.ready ? 'Разлом доступен' : ores[coreIndex].name));
    assign(this.dom['objective-value'],`${next ? dec(Math.min(current,target)) : n(Math.min(current,target))} / ${n(target)}`);
    this.dom['objective-fill'].style.width = `${Math.min(1,current/target)*100}%`;
  }

  rates() {
    const { dust, stock } = this.game.rates();
    assign(this.balances[0].querySelector('em'),`+${walletText(dust)}/мин`);
    stock.forEach((amount,index)=>{
      if (index <= this.game.state.unlocked) assign(this.balances[index+2].querySelector('em'),`+${walletText(amount)}/мин`);
    });
  }

  aim(cursor, targets) {
    const { dom, game } = this;
    const introHidden = Boolean(targets.length || game.state.lifetime.strikes);
    const targetHidden = !targets.length;
    if (dom['field-intro'].hidden !== introHidden) dom['field-intro'].hidden = introHidden;
    if (dom['target-info'].hidden !== targetHidden) dom['target-info'].hidden = targetHidden;
    if (!targets.length) return;
    const field = game.state.field;
    const nearest = targets.reduce((a,b)=>game.screenDistance(field[a],cursor)<game.screenDistance(field[b],cursor)?a:b);
    const slot = game.state.field[nearest];
    const ore = ores[slot.layer];
    if (dom['target-icon'].dataset.ore !== ore.id) {
      dom['target-icon'].dataset.ore = ore.id;
      dom['target-icon'].innerHTML = oreIcon(slot.layer);
    }
    assign(dom['target-name'],ore.name);
    assign(dom['target-depth'],targets.length>1 ? `${n(targets.length)} В РАДИУСЕ` : `СЛОЙ ${slot.layer+1} ИЗ ${slot.top+1}`);
    assign(dom['target-hp'],`${n(Math.ceil(slot.hp))} / ${n(ore.hp)}`);
  }

  event(type,detail) {
    if (type === 'buy' && (detail.id === 'count' || detail.id === 'slots')) this.toast(`${detail.name} · +1`);
    if (type === 'unlock') {
      const {dom} = this;
      const index = this.game.state.unlocked, profile = depths[index];
      this.handlers.clearAim();
      if (dom['mobile-drawer'].open) dom['mobile-drawer'].close();
      assign(dom['descent-label'],`ОТКРЫТ ГОРИЗОНТ ${String(index+1).padStart(2,'0')} · ${ores[index].name.toUpperCase()}`);
      assign(dom['descent-title'],profile.title);
      assign(dom['descent-detail'],profile.caption);
      dom.descent.style.setProperty('--descent-accent',profile.light);
    }
    if (type === 'rift' || type === 'reset') {
      this.handlers.clearAim();
      this.selectTab(type === 'rift' ? 'core' : 'player',0);
      this.toast(type === 'rift' ? `Разлом открыт · +${n(detail.reward)} осколков ядра` : 'Началась новая смена');
    }
  }

  descent(travel) {
    const overlay = this.dom.descent;
    if (!travel) {
      if (!overlay.hidden) {
        const focus = document.activeElement === this.dom['skip-descent'];
        overlay.hidden = true;
        if (focus) this.dom.field.focus({preventScroll:true});
      }
      return;
    }
    if (overlay.hidden) overlay.hidden = false;
    const p = travel.progress;
    const opacity = travel.duration < 500 ? 1 : Math.max(0,Math.min(1,(p-.42)*8,(1-p)*9));
    overlay.style.setProperty('--caption-opacity',opacity);
    overlay.style.setProperty('--caption-y',`${(1-opacity)*9}px`);
  }

  save(ok) {
    assign(this.dom['save-status'], ok ? 'Прогресс сохранён' : 'Хранилище недоступно');
  }

  toast(text) {
    const element = document.createElement('div');
    element.className = 'toast';
    element.textContent = text;
    if (this.dom.toasts.children.length >= 3) this.dom.toasts.firstElementChild.remove();
    this.dom.toasts.append(element);
    setTimeout(()=>element.remove(),3600);
  }
}
