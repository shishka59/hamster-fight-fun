(() => {
  'use strict';
  const STORAGE_KEY = 'iron_paw_arena_save_v1';

  function fmt(n) {
    n = Math.floor(Number(n) || 0);
    if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(2).replace(/\.00$/, '') + 'M';
    if (n >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return n.toLocaleString('ru-RU');
  }

  class SoundFX {
    constructor() { this.enabled = true; this.ctx = null; }
    unlock() {
      if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(freq, dur, type = 'triangle', vol = 0.07, slideTo = null) {
      if (!this.enabled) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + dur);
    }
    hit() { this.tone(190, 0.09, 'sawtooth', 0.07, 70); }
    crit() { this.tone(420, 0.12, 'square', 0.08, 140); }
    shield() { this.tone(320, 0.2, 'sine', 0.08, 640); }
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.13, 'triangle', 0.07), i * 60)); }
  }
  const sfx = new SoundFX();

  const SLOTS = [
    { id: 'weapon', name: 'Оружие', icon: '🥊', baseNames: ['Плазменные Кастеты', 'Когти Сверхновой', 'Кулаки Разрушителя'] },
    { id: 'helmet', name: 'Шлем', icon: '🪖', baseNames: ['Кибер-Визор MK-X', 'Шлем Грандмастера', 'Нейро-Корона'] },
    { id: 'armor', name: 'Броня', icon: '🥋', baseNames: ['Титановый Жилет', 'Экзо-Кираса Арены', 'Броня Абсолюта'] },
    { id: 'gloves', name: 'Перчатки', icon: '🦾', baseNames: ['Серво-Лапы', 'Импульсные Перчатки', 'Перчатки Молнии'] },
    { id: 'belt', name: 'Пояс', icon: '👑', baseNames: ['Пояс Чемпиона', 'Реакторный Пояс', 'Пояс Бессмертного'] },
    { id: 'amulet', name: 'Амулет', icon: '💠', baseNames: ['Ядро Ярости', 'Чип Берсерка', 'Сфера Титана'] }
  ];

  const RARITIES = [
    { id: 'rare', label: 'Редкий', mult: 1.35 },
    { id: 'epic', label: 'Эпический', mult: 1.85 },
    { id: 'legend', label: 'Легендарный', mult: 2.6 },
    { id: 'mythic', label: 'Мифический', mult: 3.7 },
    { id: 'titan', label: 'Титановый', mult: 5.2 }
  ];

  const TALENTS = [
    { id: 'atk', name: 'Железный Кулак', icon: '💥', desc: '+4% к общему урону за уровень', baseCost: 12000 },
    { id: 'hp', name: 'Сердце Титана', icon: '❤️', desc: '+5% к запасу здоровья за уровень', baseCost: 12000 },
    { id: 'def', name: 'Реактивная Броня', icon: '🛡️', desc: '+4% к броне бойца за уровень', baseCost: 14000 },
    { id: 'crit', name: 'Нейро-Прицел', icon: '🎯', desc: '+0.6% к шансу крита (до 85%)', baseCost: 18000 },
    { id: 'critDmg', name: 'Сокрушение', icon: '⚡', desc: '+8% к критическому урону за уровень', baseCost: 18000 },
    { id: 'vamp', name: 'Вампирский Коготь', icon: '🩸', desc: '+0.5% вампиризма от урона', baseCost: 20000 }
  ];

  const BOT_ARCHETYPES = [
    { prefix: 'Дрон-Боксёр', color1: '#64748b', color2: '#38bdf8', eye: '#f43f5e' },
    { prefix: 'Кибер-Шиноби', color1: '#312e81', color2: '#a855f7', eye: '#22d3ee' },
    { prefix: 'Турбо-Гладиатор', color1: '#7f1d1d', color2: '#f97316', eye: '#fde047' },
    { prefix: 'Меха-Крушитель', color1: '#1e293b', color2: '#10b981', eye: '#fb7185' },
    { prefix: 'ОМЕГА-ТИТАН', color1: '#0f172a', color2: '#06b6d4', eye: '#f43f5e' }
  ];

  function generateItem(level, rarityId, forcedSlot = null) {
    const slotObj = forcedSlot ? SLOTS.find((s) => s.id === forcedSlot) : SLOTS[Math.floor(Math.random() * SLOTS.length)];
    const rarObj = RARITIES.find((r) => r.id === rarityId) || RARITIES[2];
    const scale = level * rarObj.mult * (0.95 + Math.random() * 0.12);
    const atk = Math.round(scale * (slotObj.id === 'weapon' ? 38 : 18));
    const hp = Math.round(scale * (slotObj.id === 'armor' ? 210 : 120));
    const def = Math.round(scale * 16);
    const crit = Math.min(18, Math.round(rarObj.mult * 2.5));
    return {
      uid: 'v1_' + Math.random().toString(36).slice(2, 8),
      slot: slotObj.id, icon: slotObj.icon, name: slotObj.baseNames[rarObj.mult >= 3.7 ? 2 : 1],
      rarity: rarObj.id, rarityLabel: rarObj.label, level, atk, hp, def, crit,
      score: Math.round(atk * 3.2 + hp * 0.45 + def * 2.5)
    };
  }

  function createDefaultState() {
    const startLevel = 999;
    const equipped = {};
    SLOTS.forEach((s, i) => { equipped[s.id] = generateItem(startLevel, i < 2 ? 'titan' : 'mythic', s.id); });
    return {
      level: startLevel, coins: 2500000, gems: 5000, wins: 142, streak: 28, maxHit: 412800,
      towerFloor: 1, league: 'cyber', autoFight: true, speed: 2, sound: true,
      talents: { atk: 55, hp: 55, def: 45, crit: 40, critDmg: 50, vamp: 35 },
      equipped, inventory: [generateItem(startLevel, 'titan', 'weapon')], recentDrops: []
    };
  }

  const state = (() => {
    const base = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      const merged = Object.assign({}, base, parsed);
      merged.talents = Object.assign({}, base.talents, parsed.talents || {});
      merged.equipped = Object.assign({}, base.equipped, parsed.equipped || {});
      return merged;
    } catch (_) { return base; }
  })();
  sfx.enabled = state.sound !== false;
  let activeV1Tab = 'arena';
  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} }

  function getHeroStats() {
    let gA = 0, gH = 0, gD = 0, gC = 0;
    Object.values(state.equipped).forEach((it) => { if (it) { gA += it.atk; gH += it.hp; gD += it.def; gC += it.crit; } });
    const atk = Math.round((state.level * 48 + gA) * (1 + (state.talents.atk || 0) * 0.04));
    const maxHp = Math.round((state.level * 340 + gH) * (1 + (state.talents.hp || 0) * 0.05));
    const def = Math.round((state.level * 22 + gD) * (1 + (state.talents.def || 0) * 0.04));
    const critChance = Math.min(85, Math.round(18 + gC * 0.5 + (state.talents.crit || 0) * 0.6));
    const critDmg = Math.round(210 + (state.talents.critDmg || 0) * 8);
    const vamp = Math.min(45, Number((6 + (state.talents.vamp || 0) * 0.5).toFixed(1)));
    const power = Math.round(atk * 4.2 + maxHp * 0.55 + def * 3.1);
    return { atk, maxHp, def, critChance, critDmg, vamp, power };
  }

  function renderHeroSVG() {
    return `<svg viewBox="0 0 160 180" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="80" cy="162" rx="52" ry="11" fill="rgba(251,191,36,0.24)" />
      <circle cx="46" cy="36" r="16" fill="#b45309" stroke="#fbbf24" stroke-width="3"/>
      <circle cx="114" cy="36" r="16" fill="#b45309" stroke="#fbbf24" stroke-width="3"/>
      <rect x="40" y="88" width="80" height="62" rx="22" fill="#1e293b" stroke="#38bdf8" stroke-width="2.5"/>
      <circle cx="80" cy="114" r="11" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="2.5"/>
      <rect x="43" y="132" width="74" height="13" rx="5" fill="#fbbf24" stroke="#78350f" stroke-width="2"/>
      <ellipse cx="80" cy="62" rx="42" ry="34" fill="#d97706" stroke="#fde68a" stroke-width="2"/>
      <rect x="46" y="45" width="68" height="20" rx="9" fill="#090d16" stroke="#38bdf8" stroke-width="2.2"/>
      <rect x="52" y="49" width="23" height="11" rx="5" fill="#38bdf8"/>
      <rect x="85" y="49" width="23" height="11" rx="5" fill="#38bdf8"/>
      <polygon points="66,30 73,16 80,25 87,16 94,30" fill="#fbbf24"/>
      <rect x="14" y="96" width="28" height="32" rx="10" fill="#0284c7" stroke="#7dd3fc" stroke-width="2.5"/>
      <rect x="116" y="92" width="32" height="36" rx="11" fill="#ea580c" stroke="#fde047" stroke-width="2.5"/>
    </svg>`;
  }

  function renderBotSVG(arch) {
    return `<svg viewBox="0 0 160 180" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="80" cy="162" rx="48" ry="10" fill="rgba(244,63,94,0.22)" />
      <rect x="38" y="82" width="84" height="66" rx="16" fill="${arch.color1}" stroke="${arch.color2}" stroke-width="3"/>
      <polygon points="80,96 95,112 80,128 65,112" fill="${arch.eye}"/>
      <rect x="46" y="30" width="68" height="48" rx="14" fill="${arch.color1}" stroke="${arch.color2}" stroke-width="2.8"/>
      <rect x="54" y="45" width="52" height="15" rx="6" fill="#090d16"/>
      <circle cx="68" cy="52.5" r="5" fill="${arch.eye}"/><circle cx="92" cy="52.5" r="5" fill="${arch.eye}"/>
      <rect x="14" y="102" width="26" height="30" rx="8" fill="#0f172a" stroke="${arch.eye}" stroke-width="2.5"/>
      <rect x="120" y="102" width="26" height="30" rx="8" fill="#0f172a" stroke="${arch.eye}" stroke-width="2.5"/>
    </svg>`;
  }

  const floatLayer = document.getElementById('floating-layer');
  function showFloatingText(text, side, kind = '') {
    const el = document.createElement('div');
    el.className = `float-dmg ${kind}`;
    el.textContent = text;
    el.style.left = `${(side === 'bot' ? 73 : 27) + (Math.random() - 0.5) * 10}%`;
    el.style.top = `${30 + Math.random() * 20}%`;
    floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 780);
  }

  const logEl = document.getElementById('combat-log');
  function addLog(msg, cls = '') {
    const div = document.createElement('div');
    div.className = `log-line ${cls}`;
    div.textContent = msg;
    logEl.prepend(div);
    while (logEl.children.length > 20) logEl.removeChild(logEl.lastChild);
  }

  let toastTimer = null;
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 1800);
  }

  const battle = { active: false, heroHp: 100, heroMaxHp: 100, heroShield: 0, bot: null, cooldowns: { thunder: 0, shield: 0, fury: 0 }, heroTurn: 0.4, botTurn: 0.8, nextTimer: null };

  function startNewBattle() {
    clearTimeout(battle.nextTimer);
    const h = getHeroStats();
    battle.heroMaxHp = h.maxHp; battle.heroHp = h.maxHp; battle.heroShield = 0;
    const lvl = state.league === 'street' ? 220 : state.league === 'titans' ? Math.round(state.level * 1.1) : state.league === 'tower' ? 920 + state.towerFloor * 40 : Math.round(state.level * 0.9);
    const arch = BOT_ARCHETYPES[Math.floor(Math.random() * BOT_ARCHETYPES.length)];
    const maxHp = Math.round(lvl * 430);
    battle.bot = { name: `${arch.prefix} #${Math.floor(10 + Math.random() * 89)}`, level: lvl, arch, hp: maxHp, maxHp, atk: Math.round(lvl * 44), def: Math.round(lvl * 18), rewardCoins: Math.round(lvl * 40), rewardGems: 10 };
    battle.active = true;
    document.getElementById('battle-banner').classList.add('hidden');
    document.getElementById('hero-sprite').classList.remove('ko');
    const bEl = document.getElementById('bot-sprite');
    bEl.classList.remove('ko'); bEl.innerHTML = renderBotSVG(arch);
    document.getElementById('arena-bot-name').textContent = battle.bot.name;
    document.getElementById('arena-bot-lvl').textContent = battle.bot.level;
    updateBars();
  }

  function updateBars() {
    document.getElementById('hero-hp-bar').style.width = `${Math.max(0, (battle.heroHp / battle.heroMaxHp) * 100)}%`;
    document.getElementById('hero-shield-bar').style.width = `${Math.min(100, (battle.heroShield / battle.heroMaxHp) * 100)}%`;
    document.getElementById('hero-hp-text').textContent = `${fmt(battle.heroHp)} / ${fmt(battle.heroMaxHp)}`;
    if (battle.bot) {
      document.getElementById('bot-hp-bar').style.width = `${Math.max(0, (battle.bot.hp / battle.bot.maxHp) * 100)}%`;
      document.getElementById('bot-hp-text').textContent = `${fmt(battle.bot.hp)} / ${fmt(battle.bot.maxHp)}`;
    }
  }

  function heroHit(mult = 1, forceCrit = false) {
    if (!battle.active || !battle.bot) return;
    const h = getHeroStats();
    const isCrit = forceCrit || Math.random() * 100 < h.critChance;
    let dmg = Math.round(h.atk * mult * (isCrit ? h.critDmg / 100 : 1));
    battle.bot.hp = Math.max(0, battle.bot.hp - dmg);
    if (dmg > state.maxHit) state.maxHit = dmg;
    const hEl = document.getElementById('hero-sprite'), bEl = document.getElementById('bot-sprite');
    hEl.classList.add('attack'); bEl.classList.add('hit');
    setTimeout(() => { hEl.classList.remove('attack'); bEl.classList.remove('hit'); }, 120);
    if (isCrit) { sfx.crit(); showFloatingText(`💥 ${fmt(dmg)} КРИТ!`, 'bot', 'crit'); }
    else { sfx.hit(); showFloatingText(`-${fmt(dmg)}`, 'bot'); }
    updateBars();
    if (battle.bot.hp <= 0) {
      battle.active = false;
      bEl.classList.add('ko');
      sfx.win();
      state.wins++; state.streak++; state.coins += battle.bot.rewardCoins; state.gems += battle.bot.rewardGems;
      if (state.league === 'tower') state.towerFloor++;
      document.getElementById('battle-banner').classList.remove('hidden');
      document.getElementById('banner-reward').textContent = `+${fmt(battle.bot.rewardCoins)} 🪙`;
      addLog(`🏆 ${battle.bot.name} повержен!`, 'win');
      saveState();
      if (activeV1Tab === 'arena') refreshAllUI();
      if (state.autoFight && activeV1Tab === 'arena') battle.nextTimer = setTimeout(startNewBattle, 700);
    }
  }

  function botHit() {
    if (!battle.active || !battle.bot) return;
    let dmg = Math.max(1, Math.round(battle.bot.atk * 0.7));
    if (battle.heroShield > 0) { const ab = Math.min(battle.heroShield, dmg); battle.heroShield -= ab; dmg -= ab; }
    battle.heroHp = Math.max(1, battle.heroHp - dmg);
    showFloatingText(`-${fmt(dmg)}`, 'hero', 'enemy');
    updateBars();
  }

  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - prev) / 1000) * state.speed;
    prev = now;
    ['thunder', 'shield', 'fury'].forEach((k) => {
      if (battle.cooldowns[k] > 0) battle.cooldowns[k] = Math.max(0, battle.cooldowns[k] - dt);
      const el = document.getElementById(`cd-${k}`);
      if (battle.cooldowns[k] > 0.05) { el.classList.remove('hidden'); el.textContent = `${battle.cooldowns[k].toFixed(1)}с`; }
      else el.classList.add('hidden');
    });
    if (battle.active && activeV1Tab === 'arena') {
      battle.heroTurn -= dt;
      if (battle.heroTurn <= 0) { battle.heroTurn = 0.8; heroHit(1, false); }
      if (battle.active) { battle.botTurn -= dt; if (battle.botTurn <= 0) { battle.botTurn = 1.05; botHit(); } }
    }
    requestAnimationFrame(loop);
  }

  function refreshAllUI() {
    const h = getHeroStats();
    document.getElementById('hud-level').textContent = `УР. ${state.level}`;
    document.getElementById('arena-hero-lvl').textContent = state.level;
    document.getElementById('profile-level').textContent = state.level;
    document.getElementById('forge-lvl-label').textContent = state.level;
    document.getElementById('hud-power').textContent = fmt(h.power);
    document.getElementById('hud-coins').textContent = fmt(state.coins);
    document.getElementById('hud-gems').textContent = fmt(state.gems);
    document.getElementById('stat-wins').textContent = fmt(state.wins);
    document.getElementById('stat-streak').textContent = `${state.streak} 🔥`;
    document.getElementById('stat-max-hit').textContent = fmt(state.maxHit);
    document.getElementById('tower-floor-badge').textContent = `#${state.towerFloor}`;
    document.getElementById('btn-auto').textContent = state.autoFight ? '🤖 Авто: ВКЛ' : '🤖 Авто: ВЫКЛ';
    document.getElementById('btn-auto').classList.toggle('active', state.autoFight);
    document.getElementById('btn-speed').textContent = `⏩ x${state.speed}`;
    document.getElementById('sound-toggle').textContent = sfx.enabled ? '🔊' : '🔇';

    document.getElementById('fighter-stats-grid').innerHTML = [
      ['💥 Урон', fmt(h.atk)], ['❤️ Здоровье', fmt(h.maxHp)], ['🛡️ Броня', fmt(h.def)],
      ['🎯 Крит', `${h.critChance}%`], ['⚡ Крит. урон', `${h.critDmg}%`], ['🩸 Вампиризм', `${h.vamp}%`]
    ].map(([k, v]) => `<div class="stat-box"><span>${k}</span><strong>${v}</strong></div>`).join('');

    document.getElementById('gear-slots-grid').innerHTML = SLOTS.map((s) => {
      const it = state.equipped[s.id];
      return `<div class="gear-slot-card rarity-${it.rarity}"><div class="gear-left"><div class="gear-icon">${it.icon}</div><div class="gear-meta"><span class="gear-title text-${it.rarity}">${it.name}</span><span class="gear-sub">Ур. ${it.level} · +${fmt(it.atk)} УРН</span></div></div><button class="item-btn" data-upgrade-slot="${s.id}" type="button">+Ур</button></div>`;
    }).join('');

    document.getElementById('inv-count').textContent = state.inventory.length;
    document.getElementById('inventory-list').innerHTML = state.inventory.length
      ? state.inventory.map((it) =>
          `<div class="inv-item-card rarity-${it.rarity}"><div class="gear-left"><div class="gear-icon">${it.icon}</div><div class="gear-meta"><span class="gear-title text-${it.rarity}">${it.name} (${it.rarityLabel})</span><span class="gear-sub">Ур. ${it.level} · УРН ${fmt(it.atk)} · HP ${fmt(it.hp)}</span></div></div><button class="item-btn" data-equip-uid="${it.uid}" type="button">Надеть</button></div>`
        ).join('')
      : `<div class="inv-item-card"><span class="gear-sub">Инвентарь пуст — откройте контейнеры в Кузнице!</span></div>`;

    document.getElementById('talents-list').innerHTML = TALENTS.map((t) =>
      `<div class="talent-card"><div class="talent-info"><div class="talent-emoji">${t.icon}</div><div class="talent-text"><h4>${t.name} · Ур. ${state.talents[t.id] || 0}</h4><p>${t.desc}</p></div></div><button class="item-btn" data-talent="${t.id}" type="button">+1 (${fmt(t.baseCost)} 🪙)</button></div>`
    ).join('');

    const dropsEl = document.getElementById('recent-drops-list');
    if (dropsEl) {
      dropsEl.innerHTML = (state.recentDrops && state.recentDrops.length)
        ? state.recentDrops.map((it) =>
            `<div class="inv-item-card rarity-${it.rarity}"><div class="gear-left"><div class="gear-icon">${it.icon}</div><div class="gear-meta"><span class="gear-title text-${it.rarity}">${it.name} · ${it.rarityLabel}</span><span class="gear-sub">Ур. ${it.level}</span></div></div></div>`
          ).join('')
        : `<div class="inv-item-card"><span class="gear-sub">Откройте контейнер выше, чтобы получить трофеи!</span></div>`;
    }
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeV1Tab = btn.dataset.tab;
      if (activeV1Tab !== 'arena') clearTimeout(battle.nextTimer);
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `tab-${activeV1Tab}`));
      refreshAllUI();
      if (activeV1Tab === 'arena' && state.autoFight && !battle.active) startNewBattle();
    });
  });
  document.getElementById('hud-level-btn').addEventListener('click', () => {
    document.querySelector('.tab-btn[data-tab="fighter"]').click();
  });
  document.getElementById('sound-toggle').addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    state.sound = sfx.enabled;
    saveState();
    refreshAllUI();
  });
  document.getElementById('tab-fighter').addEventListener('click', (e) => {
    const eq = e.target.closest('[data-equip-uid]');
    if (eq) {
      const idx = state.inventory.findIndex((x) => x.uid === eq.dataset.equipUid);
      if (idx !== -1) {
        const it = state.inventory.splice(idx, 1)[0];
        const prev = state.equipped[it.slot];
        state.equipped[it.slot] = it;
        if (prev) state.inventory.push(prev);
        saveState(); refreshAllUI();
      }
      return;
    }
    const up = e.target.closest('[data-upgrade-slot]');
    if (up) {
      const slot = up.dataset.upgradeSlot;
      const cur = state.equipped[slot];
      if (!cur || state.coins < 15000) return showToast('Нужно 15K 🪙');
      state.coins -= 15000;
      state.equipped[slot] = generateItem(Math.max(cur.level + 25, state.level), cur.rarity, slot);
      showToast(`⚡ ${cur.name} усилен!`);
      saveState(); refreshAllUI();
    }
  });
  document.getElementById('btn-equip-best').addEventListener('click', () => {
    let swapped = 0;
    SLOTS.forEach((s) => {
      let bestIdx = -1, bestScore = state.equipped[s.id] ? state.equipped[s.id].score : -1;
      state.inventory.forEach((it, idx) => { if (it.slot === s.id && it.score > bestScore) { bestScore = it.score; bestIdx = idx; } });
      if (bestIdx !== -1) {
        const chosen = state.inventory.splice(bestIdx, 1)[0];
        if (state.equipped[s.id]) state.inventory.push(state.equipped[s.id]);
        state.equipped[s.id] = chosen; swapped++;
      }
    });
    showToast(swapped ? `⚡ Надето лучших вещей: ${swapped}` : 'Уже надето лучшее!');
    saveState(); refreshAllUI();
  });
  document.getElementById('btn-salvage').addEventListener('click', () => {
    if (!state.inventory.length) return showToast('Инвентарь уже пуст');
    const gain = state.inventory.length * 18000;
    state.inventory = []; state.coins += gain;
    showToast(`🔨 Разобрано (+${fmt(gain)} 🪙)`);
    saveState(); refreshAllUI();
  });
  document.querySelectorAll('.league-chip').forEach((c) => {
    c.addEventListener('click', () => {
      state.league = c.dataset.league;
      document.querySelectorAll('.league-chip').forEach((x) => x.classList.toggle('active', x === c));
      startNewBattle();
    });
  });
  document.getElementById('skill-thunder').addEventListener('click', () => { if (battle.cooldowns.thunder <= 0) { battle.cooldowns.thunder = 5; heroHit(2.8, true); } });
  document.getElementById('skill-shield').addEventListener('click', () => { if (battle.cooldowns.shield <= 0) { battle.cooldowns.shield = 7; battle.heroShield = Math.round(battle.heroMaxHp * 0.3); sfx.shield(); updateBars(); } });
  document.getElementById('skill-fury').addEventListener('click', () => { if (battle.cooldowns.fury <= 0) { battle.cooldowns.fury = 8; for (let i = 0; i < 4; i++) setTimeout(() => heroHit(1, i === 3), i * 100); } });
  document.getElementById('btn-fight').addEventListener('click', startNewBattle);
  document.getElementById('btn-auto').addEventListener('click', () => { state.autoFight = !state.autoFight; refreshAllUI(); if (state.autoFight && !battle.active) startNewBattle(); });
  document.getElementById('btn-speed').addEventListener('click', () => { state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1; refreshAllUI(); });
  document.querySelectorAll('[data-add-lvl]').forEach((b) => b.addEventListener('click', () => { state.level += Number(b.dataset.addLvl); showToast(`Уровень ${state.level}!`); saveState(); refreshAllUI(); }));
  document.getElementById('btn-max-all-skills').addEventListener('click', () => { TALENTS.forEach((t) => { state.talents[t.id] += 10; }); saveState(); refreshAllUI(); });
  document.getElementById('talents-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-talent]');
    if (!b) return;
    const t = TALENTS.find((x) => x.id === b.dataset.talent);
    if (!t || state.coins < t.baseCost) return showToast('Недостаточно монет 🪙');
    state.coins -= t.baseCost;
    state.talents[t.id] = (state.talents[t.id] || 0) + 1;
    saveState(); refreshAllUI();
  });
  document.getElementById('btn-free-supply').addEventListener('click', () => { state.coins += 1000000; state.gems += 2000; showToast('+1M 🪙 и +2 000 💎!'); saveState(); refreshAllUI(); });
  document.querySelectorAll('[data-chest]').forEach((b) => b.addEventListener('click', () => {
    const type = b.dataset.chest;
    const count = Number(b.dataset.count) || 1;
    if (type === 'titan') {
      const gCost = count === 5 ? 700 : 150;
      if (state.gems < gCost) return showToast('Недостаточно 💎');
      state.gems -= gCost;
    } else {
      const cCost = (type === 'legend' ? 50000 : 5000) * count;
      if (state.coins < cCost) return showToast('Недостаточно 🪙');
      state.coins -= cCost;
    }
    const dropped = [];
    for (let i = 0; i < count; i++) {
      const rar = type === 'titan' ? 'titan' : type === 'legend' ? 'mythic' : 'epic';
      const it = generateItem(state.level, rar);
      dropped.push(it);
      if (state.inventory.length < 24) state.inventory.unshift(it);
    }
    state.recentDrops = [...dropped, ...(state.recentDrops || [])].slice(0, 6);
    showToast(`🎁 Получено предметов: ${count}!`);
    saveState(); refreshAllUI();
  }));

  document.getElementById('hero-sprite').innerHTML = renderHeroSVG();
  document.getElementById('profile-hero-preview').innerHTML = renderHeroSVG();
  refreshAllUI();
  startNewBattle();
  requestAnimationFrame(loop);
})();
