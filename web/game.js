(() => {
  'use strict';

  const SAVE_KEY = 'golden_capybara_knights_save_v2';

  function fmt(n) {
    n = Math.floor(Number(n) || 0);
    if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(2).replace(/\.00$/, '') + 'M';
    if (n >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return n.toLocaleString('ru-RU');
  }

  function haptic(style = 'light') {
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptics) {
        window.webkit.messageHandlers.haptics.postMessage(style);
      } else if (navigator.vibrate) {
        navigator.vibrate(style === 'heavy' ? 28 : 10);
      }
    } catch (_) {}
  }

  class SoundFX {
    constructor() { this.enabled = true; this.ctx = null; }
    unlock() {
      if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    play(freq, dur, type = 'triangle', vol = 0.07, slide = null) {
      if (!this.enabled) return;
      this.unlock();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(25, slide), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + dur);
    }
    maceHit() { this.play(170, 0.1, 'sawtooth', 0.08, 65); }
    critHit() {
      this.play(360, 0.13, 'square', 0.08, 120);
      setTimeout(() => this.play(740, 0.12, 'triangle', 0.07, 980), 40);
    }
    capyBeam() { [587, 784, 1046].forEach((f, i) => setTimeout(() => this.play(f, 0.11, 'sine', 0.08), i * 45)); }
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.play(f, 0.14, 'triangle', 0.07), i * 65)); }
  }
  const sfx = new SoundFX();

  const LEFT_SLOTS = [
    { id: 'weapon', hint: 'ОРУЖ', icon: '☀️', topName: 'Булава Солнечного Бога' },
    { id: 'helmet', hint: 'ШЛЕМ', icon: '🪖', topName: 'Топфхельм Небесного Титана' },
    { id: 'chest',  hint: 'ЛАТЫ', icon: '🛡️', topName: 'Чешуйчатый Доспех Дракона' }
  ];

  const RIGHT_SLOTS = [
    { id: 'offhand', hint: 'ЩИТ',  icon: '⚔️', topName: 'Клинок-Эгида Вечности' },
    { id: 'gloves',  hint: 'РУКИ', icon: '🧤', topName: 'Перчатки Короля-Рыцаря' },
    { id: 'boots',   hint: 'НОГИ', icon: '👢', topName: 'Сапоги Звёздного Вихря' }
  ];

  const ACCESSORY_SLOTS = [
    { id: 'bracelet', hint: 'БРАСЛ', icon: '⛓️', topName: 'Наручи Громовержца' },
    { id: 'earrings', hint: 'СЕРЬГИ', icon: '✨', topName: 'Серьги Феникса' },
    { id: 'amulet',   hint: 'АМУЛ', icon: '📿', topName: 'Амулет Бессмертия' },
    { id: 'ring',     hint: 'КОЛЬЦО', icon: '💍', topName: 'Кольцо Всевластия' },
    { id: 'paw',      hint: '🐾 ЛАПА', icon: '🦫', topName: 'Золотая Капибара ★12' }
  ];

  const ALL_SLOTS = [...LEFT_SLOTS, ...RIGHT_SLOTS, ...ACCESSORY_SLOTS];

  const SKILL_BRANCHES = [
    { id: 'mace', name: 'Гнев Солнечной Булавы', icon: '☀️', desc: '+6% к атаке рыцаря за ранг', baseCost: 25000 },
    { id: 'titanArmor', name: 'Непробиваемый Топфхельм', icon: '🪖', desc: '+7% к здоровью и броне за ранг', baseCost: 25000 },
    { id: 'capyAura', name: 'Благословение Золотой Капибары', icon: '🦫', desc: '+10% к урону луча Капибары и исцелению', baseCost: 30000 },
    { id: 'crit', name: 'Королевское Сокрушение', icon: '💥', desc: '+12% к критическому урону за ранг', baseCost: 28000 },
    { id: 'haste', name: 'Боевой Натиск Ордена', icon: '⚡', desc: 'Ускоряет перезарядку ударов и навыков', baseCost: 30000 },
    { id: 'plunder', name: 'Дань Победителя', icon: '👑', desc: '+8% золота и кубков за каждого побеждённого бота', baseCost: 26000 }
  ];

  const CLAN_BOTS = [
    { name: '[БОТ] Сэр Гром-Бастион', role: 'Генерал-бот', lvl: 890, power: 42800000, trophies: 84200 },
    { name: '[БОТ] Железный Воевода', role: 'Генерал-бот', lvl: 865, power: 39100000, trophies: 79500 },
    { name: '[БОТ] Паладин Севера', role: 'Гвардеец', lvl: 840, power: 35400000, trophies: 74100 },
    { name: '[БОТ] Барон Стальной Шлем', role: 'Гвардеец', lvl: 825, power: 32900000, trophies: 69800 },
    { name: '[БОТ] Лорд Звёздной Булавы', role: 'Гвардеец', lvl: 810, power: 30200000, trophies: 65300 },
    { name: '[БОТ] Страж Цитадели MK-7', role: 'Рыцарь-бот', lvl: 795, power: 27800000, trophies: 61000 },
    { name: '[БОТ] Викинг Вальхаллы', role: 'Рыцарь-бот', lvl: 780, power: 25600000, trophies: 57400 },
    { name: '[БОТ] Мастер Рунной Ковки', role: 'Рыцарь-бот', lvl: 765, power: 23500000, trophies: 53900 },
    { name: '[БОТ] Тень Королевства', role: 'Рыцарь-бот', lvl: 750, power: 21400000, trophies: 49800 },
    { name: '[БОТ] Командор Эгиды', role: 'Рыцарь-бот', lvl: 740, power: 19800000, trophies: 46200 },
    { name: '[БОТ] Вестник Зимы', role: 'Боец-бот', lvl: 730, power: 18200000, trophies: 43100 },
    { name: '[БОТ] Хранитель Пламени', role: 'Боец-бот', lvl: 720, power: 16900000, trophies: 40500 },
    { name: '[БОТ] Сэр Ланселот-AI', role: 'Боец-бот', lvl: 710, power: 15500000, trophies: 38000 },
    { name: '[БОТ] Оруженосец Макс', role: 'Боец-бот', lvl: 700, power: 14200000, trophies: 35400 }
  ];

  const BOT_ENEMIES = [
    { name: '[БОТ] Чёрный Латник', armor: '#334155', accent: '#f97316', visor: '#ef4444' },
    { name: '[БОТ] Ледяной Ярл', armor: '#1e3a8a', accent: '#38bdf8', visor: '#7dd3fc' },
    { name: '[БОТ] Багровый Инквизитор', armor: '#7f1d1d', accent: '#fbbf24', visor: '#fde047' },
    { name: '[БОТ] Изумрудный Страж', armor: '#064e3b', accent: '#34d399', visor: '#a7f3d0' },
    { name: '[БОТ] Тёмный Сёгун', armor: '#3b0764', accent: '#e879f9', visor: '#f43f5e' }
  ];

  function makeTopItem(slotId, level, rarity = 'divine', starsOverride = null) {
    const slot = ALL_SLOTS.find((s) => s.id === slotId) || LEFT_SLOTS[0];
    const isCapy = slotId === 'paw';
    const mult = isCapy ? 9.5 : rarity === 'divine' ? 6.2 : 4.2;
    const atk = Math.round(level * 185 * mult);
    const hp = Math.round(level * 1250 * mult);
    const starCount = starsOverride || Math.max(12, Math.floor(level / 85));
    return {
      uid: 'eq_' + slotId + '_' + Math.random().toString(36).slice(2, 8),
      slot: slotId,
      icon: slot.icon,
      name: isCapy ? `Золотая Капибара ★${starCount}` : slot.topName,
      rarity: isCapy ? 'capy' : rarity,
      level,
      atk,
      hp,
      power: Math.round(atk * 4.5 + hp * 0.75)
    };
  }

  function createInitialState() {
    const startLvl = 999;
    const equipped = {};
    ALL_SLOTS.forEach((s) => {
      equipped[s.id] = makeTopItem(s.id, startLvl, s.id === 'paw' ? 'capy' : 'divine');
    });

    const bag = [
      makeTopItem('weapon', startLvl + 20, 'divine'),
      makeTopItem('helmet', startLvl + 15, 'divine'),
      makeTopItem('chest', startLvl + 10, 'divine'),
      makeTopItem('paw', startLvl + 50, 'capy'),
      makeTopItem('ring', startLvl, 'mythic'),
      makeTopItem('offhand', startLvl, 'mythic')
    ];

    return {
      level: startLvl,
      capyStars: 12,
      coins: 9999999,
      gems: 250000,
      hammers: 85000,
      trophies: 148500,
      wins: 312,
      questWins: 7,
      modeIndex: 0,
      autoBattle: true,
      potionBuff: true,
      sound: true,
      skills: { mace: 100, titanArmor: 100, capyAura: 120, crit: 100, haste: 90, plunder: 100 },
      equipped,
      bag,
      clanMessages: [
        { author: '[БОТ] Сэр Гром-Бастион', text: 'Слава нашему Главе #1! Ваша Золотая Капибара снесла босса с одного луча!' },
        { author: '[БОТ] Железный Воевода', text: 'Мы удерживаем 1-е место в мировом рейтинге кланов благодаря вашему 999+ уровню!' },
        { author: '[БОТ] Паладин Севера', text: 'Отряд ботов собрал для вас королевскую дань в казне ордена.' },
        { author: '[БОТ] Барон Стальной Шлем', text: 'Ждём вашего приказа на штурм Древнего Босса Клана!' }
      ]
    };
  }

  const state = (() => {
    const base = createInitialState();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      const merged = Object.assign({}, base, parsed);
      merged.skills = Object.assign({}, base.skills, parsed.skills || {});
      merged.equipped = Object.assign({}, base.equipped, parsed.equipped || {});
      if (merged.equipped.paw) {
        merged.equipped.paw.name = `Золотая Капибара ★${merged.capyStars}`;
      }
      return merged;
    } catch (_) {
      return base;
    }
  })();
  sfx.enabled = state.sound !== false;
  let currentTab = 'lobby';
  function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {} }

  function computeHeroStats() {
    let eqAtk = 0, eqHp = 0;
    Object.values(state.equipped).forEach((it) => { if (it) { eqAtk += it.atk || 0; eqHp += it.hp || 0; } });
    const capyMult = 1 + state.capyStars * 0.25 + (state.skills.capyAura || 0) * 0.04;
    const atkMult = (1 + (state.skills.mace || 0) * 0.06) * capyMult * (state.potionBuff ? 2.0 : 1.0);
    const hpMult = (1 + (state.skills.titanArmor || 0) * 0.07) * capyMult;
    const atk = Math.round((state.level * 620 + eqAtk) * atkMult);
    const maxHp = Math.round((state.level * 4400 + eqHp) * hpMult);
    const critDmg = 280 + (state.skills.crit || 0) * 12;
    const power = Math.round(atk * 4.2 + maxHp * 0.65 + state.capyStars * 1250000);
    return { atk, maxHp, critDmg, power };
  }

  function renderCastleScenerySVG() {
    const isPortrait = window.innerWidth <= 720 || window.innerHeight > window.innerWidth;
    if (isPortrait) {
      return `
        <svg viewBox="0 0 440 720" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="skyMistP" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#7aa5cf"/><stop offset="52%" stop-color="#bfd6ec"/><stop offset="100%" stop-color="#dce7f2"/>
            </linearGradient>
            <linearGradient id="stonePillarP" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#8b95a5"/><stop offset="50%" stop-color="#b5becb"/><stop offset="100%" stop-color="#737d8c"/>
            </linearGradient>
            <linearGradient id="snowFloorP" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#dbe4ef"/><stop offset="55%" stop-color="#c4cfde"/><stop offset="100%" stop-color="#9aa7ba"/>
            </linearGradient>
          </defs>
          <rect width="440" height="720" fill="url(#skyMistP)"/>
          <path d="M90,420 L90,145 Q220,55 350,145 L350,420 Z" fill="#9db6d1" opacity="0.65"/>
          <path d="M150,420 L150,225 Q220,175 290,225 L290,420 Z" fill="#cce0f5"/>
          <rect x="0" y="0" width="76" height="425" fill="url(#stonePillarP)"/>
          <rect x="364" y="0" width="76" height="425" fill="url(#stonePillarP)"/>
          <polygon points="22,55 54,55 38,118" fill="#d97706" stroke="#fde047" stroke-width="2.5"/>
          <polygon points="386,55 418,55 402,118" fill="#d97706" stroke="#fde047" stroke-width="2.5"/>
          <rect x="0" y="405" width="440" height="315" fill="url(#snowFloorP)"/>
          <ellipse cx="220" cy="515" rx="175" ry="52" fill="#e8eff7" opacity="0.72"/>
          <circle cx="135" cy="535" r="5.5" fill="#8b99ad" opacity="0.5"/>
          <circle cx="162" cy="515" r="5" fill="#8b99ad" opacity="0.4"/>
          <g transform="translate(-8, 195) scale(0.58)">
            <polygon points="130,10 35,145 225,145" fill="#1e5631"/>
            <polygon points="130,75 15,235 245,235" fill="#194a2a"/>
            <polygon points="130,145 -5,315 265,315" fill="#143d22"/>
            <path d="M95,62 Q130,78 165,62" stroke="#eef6ff" stroke-width="10" fill="none" stroke-linecap="round"/>
            <path d="M62,155 Q130,175 198,155" stroke="#eef6ff" stroke-width="12" fill="none" stroke-linecap="round"/>
            <circle cx="115" cy="95" r="8" fill="#fde047"/><circle cx="150" cy="128" r="9" fill="#ef4444"/>
            <circle cx="88" cy="185" r="9" fill="#fde047"/><circle cx="168" cy="205" r="9" fill="#f59e0b"/>
            <circle cx="122" cy="245" r="9" fill="#ef4444"/>
            <rect x="40" y="298" width="58" height="50" rx="5" fill="#e2d5c3" stroke="#7c2d12" stroke-width="2.5"/>
            <rect x="64" y="298" width="10" height="50" fill="#dc2626"/>
            <rect x="40" y="318" width="58" height="10" fill="#dc2626"/>
          </g>
          <g transform="translate(328, 225) scale(0.62)">
            <polygon points="90,10 25,115 155,115" fill="#1e5631"/>
            <polygon points="90,65 10,195 170,195" fill="#154225"/>
            <rect x="35" y="195" width="110" height="56" rx="6" fill="#855832" stroke="#4a2e16" stroke-width="3"/>
            <circle cx="75" cy="105" r="7" fill="#fde047"/><circle cx="112" cy="148" r="8" fill="#ef4444"/>
          </g>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 1200 620" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="skyMist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#7da7d1"/><stop offset="52%" stop-color="#bfd6ec"/><stop offset="100%" stop-color="#dce7f2"/>
          </linearGradient>
          <linearGradient id="stonePillar" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#8b95a5"/><stop offset="50%" stop-color="#b5becb"/><stop offset="100%" stop-color="#737d8c"/>
          </linearGradient>
          <linearGradient id="snowFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#dbe4ef"/><stop offset="55%" stop-color="#c4cfde"/><stop offset="100%" stop-color="#9aa7ba"/>
          </linearGradient>
        </defs>
        <rect width="1200" height="620" fill="url(#skyMist)"/>
        <path d="M420,350 L420,90 Q600,-20 780,90 L780,350 Z" fill="#9db6d1" opacity="0.65"/>
        <path d="M520,350 L520,185 Q600,130 680,185 L680,350 Z" fill="#cce0f5"/>
        <rect x="250" y="0" width="135" height="360" fill="url(#stonePillar)"/>
        <rect x="815" y="0" width="135" height="360" fill="url(#stonePillar)"/>
        <polygon points="295,0 340,0 317,78" fill="#d97706" stroke="#fde047" stroke-width="3"/>
        <polygon points="860,0 905,0 882,78" fill="#d97706" stroke="#fde047" stroke-width="3"/>
        <rect x="0" y="335" width="1200" height="285" fill="url(#snowFloor)"/>
        <ellipse cx="600" cy="435" rx="340" ry="62" fill="#e8eff7" opacity="0.7"/>
        <circle cx="435" cy="455" r="7" fill="#8b99ad" opacity="0.55"/>
        <circle cx="468" cy="432" r="7" fill="#8b99ad" opacity="0.45"/>
        <g transform="translate(45, 55)">
          <polygon points="130,10 35,145 225,145" fill="#1e5631"/>
          <polygon points="130,75 15,235 245,235" fill="#194a2a"/>
          <polygon points="130,145 -5,315 265,315" fill="#143d22"/>
          <path d="M95,62 Q130,78 165,62" stroke="#eef6ff" stroke-width="10" fill="none" stroke-linecap="round"/>
          <path d="M62,155 Q130,175 198,155" stroke="#eef6ff" stroke-width="12" fill="none" stroke-linecap="round"/>
          <circle cx="115" cy="95" r="7" fill="#fde047"/><circle cx="150" cy="128" r="8" fill="#ef4444"/>
          <circle cx="88" cy="185" r="8" fill="#fde047"/><circle cx="168" cy="205" r="9" fill="#f59e0b"/>
          <circle cx="122" cy="245" r="8" fill="#ef4444"/><circle cx="65" cy="272" r="8" fill="#fde047"/>
          <rect x="20" y="295" width="58" height="50" rx="5" fill="#e2d5c3" stroke="#7c2d12" stroke-width="2"/>
          <rect x="44" y="295" width="10" height="50" fill="#dc2626"/>
          <rect x="20" y="315" width="58" height="10" fill="#dc2626"/>
          <rect x="88" y="308" width="52" height="42" rx="5" fill="#dfd2be" stroke="#7c2d12" stroke-width="2"/>
          <rect x="110" y="308" width="9" height="42" fill="#dc2626"/>
        </g>
        <g transform="translate(955, 115)">
          <polygon points="90,10 25,115 155,115" fill="#1e5631"/>
          <polygon points="90,65 10,195 170,195" fill="#154225"/>
          <rect x="35" y="195" width="110" height="58" rx="6" fill="#855832" stroke="#4a2e16" stroke-width="3"/>
          <circle cx="75" cy="105" r="6" fill="#fde047"/><circle cx="112" cy="148" r="7" fill="#ef4444"/>
        </g>
      </svg>
    `;
  }

  let svgUidCounter = 0;
  function nextSvgUid(prefix = 'svg') {
    svgUidCounter += 1;
    return `${prefix}_${svgUidCounter}`;
  }

  function renderKnightSVG(prefix = 'knight') {
    const u = nextSvgUid(prefix);
    const helmId = `helmSteel_${u}`;
    const bodyId = `armorPlate_${u}`;
    const goldId = `sunGold_${u}`;
    const capeId = `capeRed_${u}`;
    return `
      <svg viewBox="0 0 180 190" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="${helmId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f1f5f9"/>
            <stop offset="48%" stop-color="#94a3b8"/>
            <stop offset="100%" stop-color="#475569"/>
          </linearGradient>
          <linearGradient id="${bodyId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#cbd5e1"/>
            <stop offset="55%" stop-color="#64748b"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
          <linearGradient id="${goldId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="52%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#b45309"/>
          </linearGradient>
          <linearGradient id="${capeId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#dc2626"/>
            <stop offset="100%" stop-color="#7f1d1d"/>
          </linearGradient>
        </defs>
        <ellipse cx="86" cy="174" rx="48" ry="10" fill="rgba(0,0,0,0.36)"/>
        <path d="M50,82 L31,154 Q84,167 120,149 L114,82 Z" fill="url(#${capeId})" stroke="#fde047" stroke-width="2.2"/>
        <rect x="55" y="147" width="23" height="23" rx="8" fill="#7c2d12" stroke="#fbbf24" stroke-width="2.2"/>
        <rect x="92" y="147" width="23" height="23" rx="8" fill="#7c2d12" stroke="#fbbf24" stroke-width="2.2"/>
        <ellipse cx="66.5" cy="154" rx="7" ry="3" fill="#b45309"/>
        <ellipse cx="103.5" cy="154" rx="7" ry="3" fill="#b45309"/>
        <rect x="47" y="83" width="76" height="67" rx="19" fill="url(#${bodyId})" stroke="#1e293b" stroke-width="3"/>
        <path d="M53,99 Q69,107 85,99 Q101,107 117,99" stroke="#e2e8f0" stroke-width="2" fill="none"/>
        <path d="M51,113 Q68,121 85,113 Q102,121 119,113" stroke="#e2e8f0" stroke-width="2" fill="none"/>
        <path d="M53,127 Q69,135 85,127 Q101,135 117,127" stroke="#cbd5e1" stroke-width="2" fill="none"/>
        <line x1="53" y1="136" x2="115" y2="91" stroke="#78350f" stroke-width="8.5" stroke-linecap="round"/>
        <circle cx="85" cy="113" r="6.5" fill="url(#${goldId})" stroke="#451a03" stroke-width="1.8"/>
        <ellipse cx="45" cy="96" rx="17" ry="13.5" fill="url(#${goldId})" stroke="#451a03" stroke-width="2.4"/>
        <ellipse cx="125" cy="96" rx="17" ry="13.5" fill="url(#${goldId})" stroke="#451a03" stroke-width="2.4"/>
        <polygon points="65,25 74,9 85,19 96,9 105,25" fill="url(#${goldId})" stroke="#78350f" stroke-width="2"/>
        <rect x="47" y="24" width="76" height="63" rx="14" fill="url(#${helmId})" stroke="#1e293b" stroke-width="3"/>
        <ellipse cx="85" cy="27" rx="35" ry="6" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
        <circle cx="55" cy="36" r="2" fill="#334155"/>
        <circle cx="115" cy="36" r="2" fill="#334155"/>
        <circle cx="64" cy="68" r="1.8" fill="#1e293b"/>
        <circle cx="70" cy="72" r="1.8" fill="#1e293b"/>
        <circle cx="106" cy="68" r="1.8" fill="#1e293b"/>
        <circle cx="100" cy="72" r="1.8" fill="#1e293b"/>
        <path d="M57,43 L113,43 L113,54 L92,54 L92,77 L78,77 L78,54 L57,54 Z" fill="url(#${goldId})" stroke="#451a03" stroke-width="2.2"/>
        <rect x="63" y="47" width="44" height="3.6" rx="1.8" fill="#1e1b4b"/>
        <circle cx="43" cy="124" r="11" fill="#78350f" stroke="#fbbf24" stroke-width="2.2"/>
        <circle cx="125" cy="124" r="11" fill="#78350f" stroke="#fbbf24" stroke-width="2.2"/>
        <line x1="27" y1="132" x2="144" y2="124" stroke="#334155" stroke-width="7.5" stroke-linecap="round"/>
        <line x1="27" y1="132" x2="144" y2="124" stroke="#f8fafc" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="34" y1="131.5" x2="136" y2="124.5" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>
        <g transform="translate(148, 123)">
          <polygon points="0,-28 7,-11 24,-20 13,-4 29,3 12,9 21,24 5,14 -2,29 -8,13 -24,21 -14,5 -28,-3 -12,-9 -20,-24 -5,-13"
                   fill="url(#${goldId})" stroke="#78350f" stroke-width="2.2"/>
          <circle cx="0" cy="0" r="10" fill="#fef9c3" stroke="#d97706" stroke-width="2.2"/>
          <circle cx="-2" cy="-2" r="3.5" fill="#ffffff" opacity="0.85"/>
        </g>
      </svg>
    `;
  }

  function renderGoldenCapybaraSVG(prefix = 'capy') {
    const u = nextSvgUid(prefix);
    const auraId = `capyAura_${u}`;
    const furId = `capyFur_${u}`;
    const snoutId = `capySnout_${u}`;
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="${auraId}" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stop-color="#fef08a" stop-opacity="0.72"/>
            <stop offset="65%" stop-color="#f59e0b" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${furId}" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="48%" stop-color="#fbbf24"/>
            <stop offset="100%" stop-color="#b45309"/>
          </linearGradient>
          <linearGradient id="${snoutId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fcd34d"/>
            <stop offset="100%" stop-color="#d97706"/>
          </linearGradient>
        </defs>
        <circle cx="60" cy="64" r="52" fill="url(#${auraId})"/>
        <ellipse cx="58" cy="105" rx="38" ry="8" fill="rgba(251, 191, 36, 0.45)"/>
        <rect x="28" y="93" width="12" height="14" rx="5.5" fill="#b45309" stroke="#451a03" stroke-width="2"/>
        <rect x="44" y="95" width="12" height="14" rx="5.5" fill="#d97706" stroke="#451a03" stroke-width="2"/>
        <rect x="64" y="95" width="12" height="14" rx="5.5" fill="#d97706" stroke="#451a03" stroke-width="2"/>
        <rect x="78" y="92" width="11" height="13" rx="5" fill="#b45309" stroke="#451a03" stroke-width="2"/>
        <ellipse cx="53" cy="77" rx="34" ry="24" fill="url(#${furId})" stroke="#78350f" stroke-width="2.6"/>
        <ellipse cx="52" cy="83" rx="23" ry="12" fill="#fef9c3" opacity="0.38"/>
        <rect x="51" y="38" width="49" height="36" rx="16" fill="url(#${furId})" stroke="#78350f" stroke-width="2.6"/>
        <rect x="78" y="44" width="24" height="25" rx="10" fill="url(#${snoutId})" stroke="#78350f" stroke-width="2.2"/>
        <circle cx="93" cy="52" r="2.4" fill="#451a03"/>
        <path d="M86,62 Q92,66.5 97,62" stroke="#451a03" stroke-width="2.3" fill="none" stroke-linecap="round"/>
        <ellipse cx="70" cy="50" rx="4.2" ry="3.4" fill="#291503"/>
        <circle cx="71.3" cy="49" r="1.2" fill="#ffffff"/>
        <ellipse cx="73" cy="58" rx="4.5" ry="2.6" fill="#f97316" opacity="0.45"/>
        <ellipse cx="57" cy="40" rx="6" ry="7.2" fill="#b45309" stroke="#451a03" stroke-width="2"/>
        <ellipse cx="57" cy="40" rx="3" ry="3.8" fill="#fde68a"/>
        <polygon points="57,36 61,19 69,28 76,16 83,28 91,19 94,36" fill="#fef08a" stroke="#92400e" stroke-width="2.2"/>
        <circle cx="76" cy="26" r="3.2" fill="#ef4444"/>
        <circle cx="65" cy="29" r="2" fill="#38bdf8"/>
        <circle cx="87" cy="29" r="2" fill="#38bdf8"/>
        <polygon points="18,40 21,46 27,49 21,52 18,58 15,52 9,49 15,46" fill="#fef9c3"/>
        <polygon points="105,24 107,29 112,31 107,33 105,38 103,33 98,31 103,29" fill="#fef9c3"/>
      </svg>
    `;
  }

  function renderEnemyBotSVG(bot, isBoss = false) {
    const sc = isBoss ? 'transform="scale(1.12) translate(-10,-12)"' : '';
    return `
      <svg viewBox="0 0 180 190" xmlns="http://www.w3.org/2000/svg">
        <g ${sc}>
          <ellipse cx="94" cy="174" rx="46" ry="10" fill="rgba(0,0,0,0.35)"/>
          <polygon points="62,32 45,10 74,26" fill="${bot.accent}"/>
          <polygon points="122,32 139,10 110,26" fill="${bot.accent}"/>
          <rect x="56" y="84" width="74" height="66" rx="16" fill="${bot.armor}" stroke="#0f172a" stroke-width="3"/>
          <polygon points="93,98 106,115 93,132 80,115" fill="${bot.visor}"/>
          <rect x="58" y="28" width="70" height="58" rx="14" fill="${bot.armor}" stroke="${bot.accent}" stroke-width="2.8"/>
          <rect x="66" y="46" width="54" height="14" rx="6" fill="#090d16"/>
          <circle cx="80" cy="53" r="4.5" fill="${bot.visor}"/><circle cx="106" cy="53" r="4.5" fill="${bot.visor}"/>
          <line x1="36" y1="74" x2="36" y2="162" stroke="#cbd5e1" stroke-width="6"/>
          <path d="M36,80 Q6,96 36,118 Z" fill="${bot.accent}" stroke="#0f172a" stroke-width="2.5"/>
          <rect x="64" y="150" width="20" height="20" rx="6" fill="#1e293b"/>
          <rect x="100" y="150" width="20" height="20" rx="6" fill="#1e293b"/>
        </g>
      </svg>
    `;
  }

  const snowCanvas = document.getElementById('snow-canvas');
  const sCtx = snowCanvas.getContext('2d');
  const flakes = Array.from({ length: 48 }, () => ({
    x: Math.random() * 1000, y: Math.random() * 500, r: 1.5 + Math.random() * 2.8,
    vy: 0.4 + Math.random() * 0.9, vx: -0.3 + Math.random() * 0.6
  }));

  function resizeSnow() {
    const r = snowCanvas.parentElement.getBoundingClientRect();
    if (r.width > 0) {
      snowCanvas.width = r.width;
      snowCanvas.height = r.height;
    }
    const sceneryEl = document.getElementById('castle-scenery');
    if (sceneryEl) sceneryEl.innerHTML = renderCastleScenerySVG();
  }
  window.addEventListener('resize', resizeSnow);

  function tickSnow() {
    if (snowCanvas.width > 0) {
      sCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height);
      sCtx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (const f of flakes) {
        f.y += f.vy; f.x += f.vx;
        if (f.y > snowCanvas.height) { f.y = -5; f.x = Math.random() * snowCanvas.width; }
        if (f.x < 0) f.x = snowCanvas.width;
        if (f.x > snowCanvas.width) f.x = 0;
        sCtx.beginPath(); sCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2); sCtx.fill();
      }
    }
    requestAnimationFrame(tickSnow);
  }

  const MODES = ['АРЕНА', 'ТУРНИР', 'БОСС КЛАНА'];
  const duel = {
    active: false,
    heroHp: 100,
    heroMaxHp: 100,
    bot: null,
    heroTimer: 0,
    capyTimer: 0,
    botTimer: 0,
    cd: { mace: 0, capy: 0, aegis: 0 },
    nextTimer: null
  };

  function spawnFloat(text, xPct, cls = '') {
    if (currentTab !== 'lobby') return;
    const layer = document.getElementById('float-layer');
    const el = document.createElement('div');
    el.className = `dmg-pop ${cls}`;
    el.textContent = text;
    const clampedX = Math.max(22, Math.min(76, xPct + (Math.random() - 0.5) * 8));
    el.style.left = `${clampedX}%`;
    el.style.top = `${36 + Math.random() * 18}%`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 780);
  }

  function startDuel(forceBoss = false) {
    clearTimeout(duel.nextTimer);
    const h = computeHeroStats();
    duel.heroMaxHp = h.maxHp; duel.heroHp = h.maxHp;
    const isBoss = forceBoss || state.modeIndex === 2;
    const baseBot = BOT_ENEMIES[Math.floor(Math.random() * BOT_ENEMIES.length)];
    const botLvl = isBoss ? Math.round(state.level * 1.05) : Math.max(350, Math.round(state.level * (state.modeIndex === 1 ? 0.9 : 0.72)));
    const mult = isBoss ? 3.2 : 1.0;
    const botMaxHp = Math.round(botLvl * 8500 * mult);

    duel.bot = {
      name: isBoss ? '👹 Древний Босс Клана (Бот)' : baseBot.name,
      lvl: botLvl, isBoss, hp: botMaxHp, maxHp: botMaxHp,
      atk: Math.round(botLvl * 520 * (isBoss ? 1.5 : 1)),
      rewardCoins: Math.round(botLvl * 280 * (isBoss ? 4 : 1)),
      rewardGems: isBoss ? 500 : 120, rewardTrophies: isBoss ? 450 : 120, visual: baseBot
    };
    duel.active = true; duel.heroTimer = 0.35; duel.capyTimer = 0.65; duel.botTimer = 0.9;

    const enemyEl = document.getElementById('lobby-enemy');
    enemyEl.innerHTML = renderEnemyBotSVG(baseBot, isBoss);
    enemyEl.classList.remove('hidden');
    document.getElementById('duel-hud').classList.remove('hidden');
    document.getElementById('combat-skills-overlay').classList.remove('hidden');
    document.getElementById('duel-hero-lvl').textContent = `Ур. ${state.level}`;
    document.getElementById('duel-bot-lvl').textContent = `Ур. ${duel.bot.lvl}`;
    document.getElementById('duel-bot-name').textContent = duel.bot.name;
    document.getElementById('battle-btn-text').textContent = '⚔️ ИДЁТ БОЙ...';
    syncDuelBars();
  }

  function syncDuelBars() {
    if (!duel.bot) return;
    document.getElementById('duel-hero-hp').style.width = `${Math.max(0, Math.min(100, (duel.heroHp / duel.heroMaxHp) * 100))}%`;
    document.getElementById('duel-hero-hp-txt').textContent = `${fmt(duel.heroHp)} HP`;
    document.getElementById('duel-bot-hp').style.width = `${Math.max(0, Math.min(100, (duel.bot.hp / duel.bot.maxHp) * 100))}%`;
    document.getElementById('duel-bot-hp-txt').textContent = `${fmt(duel.bot.hp)} HP`;
  }

  function knightStrike(mult = 1.0, guaranteedCrit = false) {
    if (!duel.active || !duel.bot) return;
    const h = computeHeroStats();
    const crit = guaranteedCrit || Math.random() < 0.62;
    let dmg = Math.round(h.atk * mult * (0.92 + Math.random() * 0.16));
    if (crit) dmg = Math.round(dmg * (h.critDmg / 100));
    duel.bot.hp = Math.max(0, duel.bot.hp - dmg);

    const kEl = document.getElementById('lobby-knight'), eEl = document.getElementById('lobby-enemy');
    kEl.classList.add('attack'); eEl.classList.add('hit');
    setTimeout(() => { kEl.classList.remove('attack'); eEl.classList.remove('hit'); }, 130);

    if (crit) { sfx.critHit(); haptic('heavy'); spawnFloat(`☀️ ${fmt(dmg)} КРИТ!`, 63, 'crit'); }
    else { sfx.maceHit(); haptic('light'); spawnFloat(`-${fmt(dmg)}`, 63, ''); }
    syncDuelBars();
    if (duel.bot.hp <= 0) winDuel();
  }

  function capybaraStrike() {
    if (!duel.active || !duel.bot) return;
    const h = computeHeroStats();
    const dmg = Math.round(h.atk * 1.95);
    duel.bot.hp = Math.max(0, duel.bot.hp - dmg);
    duel.heroHp = Math.min(duel.heroMaxHp, duel.heroHp + Math.round(duel.heroMaxHp * 0.15));

    const cEl = document.getElementById('lobby-capybara'), eEl = document.getElementById('lobby-enemy');
    cEl.classList.add('attack'); eEl.classList.add('hit');
    setTimeout(() => { cEl.classList.remove('attack'); eEl.classList.remove('hit'); }, 180);
    sfx.capyBeam();
    spawnFloat(`🦫✨ ${fmt(dmg)}!`, 62, 'capy');
    syncDuelBars();
    if (duel.bot.hp <= 0) winDuel();
  }

  function enemyStrike() {
    if (!duel.active || !duel.bot) return;
    const dmg = Math.max(1, Math.round(duel.bot.atk * (0.85 + Math.random() * 0.25)));
    duel.heroHp = Math.max(1, duel.heroHp - dmg);
    const eEl = document.getElementById('lobby-enemy'), kEl = document.getElementById('lobby-knight');
    eEl.classList.add('attack'); kEl.classList.add('hit');
    setTimeout(() => { eEl.classList.remove('attack'); kEl.classList.remove('hit'); }, 130);
    spawnFloat(`-${fmt(dmg)}`, 38, '');
    syncDuelBars();
  }

  function winDuel() {
    duel.active = false;
    sfx.fanfare(); haptic('heavy');
    const coinsWon = Math.round(duel.bot.rewardCoins * (1 + (state.skills.plunder || 0) * 0.08));
    state.coins += coinsWon; state.gems += duel.bot.rewardGems; state.hammers += 150;
    state.trophies += duel.bot.rewardTrophies; state.wins += 1;
    state.questWins = Math.min(10, state.questWins + 1);
    if (state.wins % 3 === 0) state.level += 1;

    if (currentTab === 'lobby') {
      showToast(`🏆 ПОБЕДА! +${fmt(coinsWon)} 🪙 · +${duel.bot.rewardTrophies} 🏆`);
    }
    document.getElementById('battle-btn-text').textContent = '⚔️ СЛЕДУЮЩИЙ БОТ';
    saveState();
    renderHUD();
    if (currentTab === 'clans') renderClans();
    if (state.autoBattle && currentTab === 'lobby') {
      duel.nextTimer = setTimeout(() => {
        if (currentTab === 'lobby' && state.autoBattle) startDuel(false);
      }, 900);
    }
  }

  function updateSkillButtonsUI() {
    const defs = [
      ['sk-sunmace', 'mace', '☀️ Удар Солнца'],
      ['sk-capybeam', 'capy', '🦫 Луч Капибары'],
      ['sk-aegis', 'aegis', '🛡️ Щит Титана']
    ];
    defs.forEach(([id, key, label]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const rem = duel.cd[key];
      if (rem > 0.05) {
        btn.disabled = true;
        btn.textContent = `${label} (${rem.toFixed(1)}с)`;
      } else {
        btn.disabled = false;
        btn.textContent = label;
      }
    });
  }

  let prevNow = performance.now();
  function combatLoop(now) {
    const rawDt = Math.min(0.1, (now - prevNow) / 1000);
    prevNow = now;

    if (currentTab === 'lobby') {
      const hasteMult = 1 + Math.min(1.5, (state.skills.haste || 0) * 0.005);
      const dt = rawDt * 1.8 * hasteMult;

      let cdDirty = false;
      ['mace', 'capy', 'aegis'].forEach((k) => {
        if (duel.cd[k] > 0) {
          duel.cd[k] = Math.max(0, duel.cd[k] - rawDt * hasteMult);
          cdDirty = true;
        }
      });
      if (cdDirty) updateSkillButtonsUI();

      if (duel.active && duel.bot) {
        duel.heroTimer -= dt;
        if (duel.heroTimer <= 0) { duel.heroTimer = 0.9; knightStrike(1.0, false); }
        if (duel.active) { duel.capyTimer -= dt; if (duel.capyTimer <= 0) { duel.capyTimer = 1.75; capybaraStrike(); } }
        if (duel.active) { duel.botTimer -= rawDt * 1.6; if (duel.botTimer <= 0) { duel.botTimer = 1.15; enemyStrike(); } }
      }
    }
    requestAnimationFrame(combatLoop);
  }

  let toastTimeout = null;
  function showToast(text) {
    const el = document.getElementById('toast');
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.add('hidden'), 2000);
  }

  function renderSlotSquare(slotDef, item) {
    if (!item) return `<div class="equip-square" data-slot="${slotDef.id}"><span class="eq-slot-hint">${slotDef.hint}</span><span class="eq-ico">${slotDef.icon}</span></div>`;
    return `
      <div class="equip-square rar-${item.rarity}" data-slot="${slotDef.id}" title="${item.name} (Ур. ${item.level}) — нажмите для усиления">
        <span class="eq-slot-hint">${slotDef.hint}</span>
        <span class="eq-ico">${item.icon}</span>
        <span class="eq-lvl">Ур.${item.level}</span>
        <span class="eq-check">✓</span>
      </div>
    `;
  }

  function renderInventory() {
    const h = computeHeroStats();
    document.getElementById('inv-left-slots').innerHTML = LEFT_SLOTS.map((s) => renderSlotSquare(s, state.equipped[s.id])).join('');
    document.getElementById('inv-right-slots').innerHTML = RIGHT_SLOTS.map((s) => renderSlotSquare(s, state.equipped[s.id])).join('');
    document.getElementById('inv-accessory-slots').innerHTML = ACCESSORY_SLOTS.map((s) => renderSlotSquare(s, state.equipped[s.id])).join('');
    document.getElementById('inv-stat-atk').textContent = fmt(h.atk);
    document.getElementById('inv-stat-power').textContent = fmt(h.power);
    document.getElementById('inv-stat-hp').textContent = fmt(h.maxHp);
    document.getElementById('bag-count').textContent = state.bag.length;
    document.getElementById('bag-grid').innerHTML = state.bag.map((it) => `
      <div class="equip-square rar-${it.rarity}" data-bag-uid="${it.uid}" title="${it.name} (Ур. ${it.level})">
        <span class="eq-ico">${it.icon}</span><span class="eq-lvl">Ур.${it.level}</span>
      </div>
    `).join('');
  }

  function renderClans() {
    const h = computeHeroStats();
    const yourTrophies = Math.max(state.trophies, CLAN_BOTS[0].trophies + 45000);
    const yourPower = Math.max(h.power, CLAN_BOTS[0].power + 50000000);
    const youRow = `
      <div class="roster-row leader-you">
        <div class="r-left">
          <span class="r-rank">#1</span><span>👑🦫</span>
          <div><span class="r-name">ВЫ (Чемпион · Ур. ${state.level})</span><span class="r-role">ГЛАВА КЛАНА</span></div>
        </div>
        <div class="r-right">🏆 ${fmt(yourTrophies)} · ✊ ${fmt(yourPower)}</div>
      </div>
    `;
    const botRows = CLAN_BOTS.map((b, idx) => `
      <div class="roster-row">
        <div class="r-left">
          <span class="r-rank">#${idx + 2}</span><span>🤖</span>
          <div><span class="r-name">${b.name} (Ур. ${b.lvl})</span><span class="r-role">${b.role}</span></div>
        </div>
        <div class="r-right">🏆 ${fmt(b.trophies)} · ✊ ${fmt(b.power)}</div>
      </div>
    `).join('');
    document.getElementById('clan-roster-list').innerHTML = youRow + botRows;
    document.getElementById('clan-chat-feed').innerHTML = state.clanMessages.map((m) => `<div class="chat-msg"><strong>${m.author}</strong>${m.text}</div>`).join('');
  }

  function renderSkillsAndEarn() {
    document.getElementById('skills-tree-grid').innerHTML = SKILL_BRANCHES.map((sk) => {
      const rank = state.skills[sk.id] || 0;
      const cost = Math.round(sk.baseCost * (1 + rank * 0.04));
      return `
        <div class="skill-node-card">
          <div><div class="shop-ico">${sk.icon}</div><h4>${sk.name} · Ранг ${rank}</h4><p>${sk.desc}</p></div>
          <button class="gold-cta-btn full" data-up-skill="${sk.id}" type="button">Усилить +5 · ${fmt(cost)} 🪙</button>
        </div>
      `;
    }).join('');

    document.getElementById('earn-cards-grid').innerHTML = `
      <div class="shop-card">
        <div class="shop-ico">🦫⛏️</div>
        <h3>Золотой Рудник Капибары</h3>
        <p>Ваш божественный питомец ★${state.capyStars} приносит +2 500 000 🪙 и +2 000 🟢 за сбор!</p>
        <button class="gold-cta-btn full" id="btn-mine-capy-card" type="button">Забрать золото Капибары</button>
      </div>
      <div class="shop-card">
        <div class="shop-ico">🏰🤖</div>
        <h3>Налог с Клана Ботов (#1)</h3>
        <p>14 рыцарей-ботов вашего ордена фармят арену и сдают ресурсы вам как Главе #1.</p>
        <button class="gold-cta-btn full" id="btn-mine-clan-card" type="button">Собрать +5 000 🔨 молотов</button>
      </div>
    `;
  }

  function renderHUD() {
    const h = computeHeroStats();
    document.getElementById('hud-lvl').textContent = state.level;
    document.getElementById('hud-xp-text').textContent = `ТОП #1 · Ур. ${state.level}`;
    document.getElementById('hud-power').textContent = fmt(h.power);
    document.getElementById('hud-gems').textContent = fmt(state.gems);
    document.getElementById('hud-hammers').textContent = fmt(state.hammers);
    document.getElementById('hud-coins').textContent = fmt(state.coins);
    document.getElementById('sound-toggle').textContent = sfx.enabled ? '🔊' : '🔇';
    document.getElementById('lobby-trophies').textContent = `🏆 ${fmt(state.trophies)}`;
    document.getElementById('quest-counter').textContent =
      state.questWins >= 10 ? 'ЗАБРАТЬ!' : `${state.questWins}/10`;
    document.getElementById('quest-bar-fill').style.width = `${(state.questWins / 10) * 100}%`;
    document.getElementById('quest-card').classList.toggle('ready', state.questWins >= 10);
    document.getElementById('btn-potion-buff').classList.toggle('buff-off', !state.potionBuff);
    document.getElementById('mode-label').textContent = MODES[state.modeIndex];
    document.getElementById('auto-label').textContent = state.autoBattle ? 'ВКЛ · x2' : 'ВЫКЛ';
    document.getElementById('btn-auto').classList.toggle('active', state.autoBattle);
  }

  function renderAll() { renderHUD(); renderInventory(); renderClans(); renderSkillsAndEarn(); }

  function switchTab(tabId) {
    haptic('light');
    currentTab = tabId;
    if (tabId !== 'lobby') {
      clearTimeout(duel.nextTimer);
    }
    document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `tab-${tabId}`));
    if (tabId === 'lobby') {
      resizeSnow();
      if (state.autoBattle && !duel.active) {
        duel.nextTimer = setTimeout(() => startDuel(state.modeIndex === 2), 350);
      }
    } else {
      renderAll();
    }
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    document.getElementById('btn-open-profile').addEventListener('click', () => {
      state.level += 100;
      ALL_SLOTS.forEach((s) => { if (state.equipped[s.id]) state.equipped[s.id] = makeTopItem(s.id, Math.max(state.equipped[s.id].level, state.level), s.id === 'paw' ? 'capy' : 'divine'); });
      sfx.fanfare(); showToast(`👑 Уровень Чемпиона и всех вещей повышен до ${state.level}!`); saveState(); renderAll();
    });
    document.getElementById('sound-toggle').addEventListener('click', () => { sfx.enabled = !sfx.enabled; state.sound = sfx.enabled; saveState(); renderHUD(); });
    document.getElementById('btn-leaderboard').addEventListener('click', () => switchTab('clans'));
    document.getElementById('btn-tournament').addEventListener('click', () => { state.modeIndex = 1; renderHUD(); startDuel(false); });
    document.getElementById('btn-clan-boss').addEventListener('click', () => { state.modeIndex = 2; renderHUD(); startDuel(true); });
    document.getElementById('btn-special-gift').addEventListener('click', () => { state.level += 100; state.coins += 2000000; sfx.fanfare(); showToast(`🎁 +100 Уровней (Ур. ${state.level}) и +2M 🪙!`); saveState(); renderAll(); });
    document.getElementById('btn-potion-buff').addEventListener('click', () => {
      state.potionBuff = !state.potionBuff;
      sfx.capyBeam();
      showToast(state.potionBuff ? '🧪 Эликсир Титана ВКЛ: урон x2!' : '🧪 Эликсир Титана ВЫКЛ');
      saveState();
      renderAll();
    });
    document.getElementById('btn-go-forge').addEventListener('click', () => switchTab('inventory'));
    document.getElementById('btn-go-mining').addEventListener('click', () => switchTab('earn'));
    document.getElementById('btn-go-inv').addEventListener('click', () => switchTab('inventory'));
    document.getElementById('btn-battle').addEventListener('click', () => startDuel(state.modeIndex === 2));
    document.getElementById('btn-mode').addEventListener('click', () => { state.modeIndex = (state.modeIndex + 1) % MODES.length; saveState(); renderHUD(); startDuel(state.modeIndex === 2); });
    document.getElementById('btn-auto').addEventListener('click', () => { state.autoBattle = !state.autoBattle; saveState(); renderHUD(); if (state.autoBattle && !duel.active) startDuel(state.modeIndex === 2); });
    document.getElementById('sk-sunmace').addEventListener('click', () => {
      if (!duel.active || duel.cd.mace > 0) return;
      duel.cd.mace = 3.5;
      updateSkillButtonsUI();
      knightStrike(2.8, true);
    });
    document.getElementById('sk-capybeam').addEventListener('click', () => {
      if (!duel.active || duel.cd.capy > 0) return;
      duel.cd.capy = 4.5;
      updateSkillButtonsUI();
      capybaraStrike();
    });
    document.getElementById('sk-aegis').addEventListener('click', () => {
      if (!duel.active || duel.cd.aegis > 0) return;
      duel.cd.aegis = 6.0;
      updateSkillButtonsUI();
      duel.heroHp = duel.heroMaxHp;
      sfx.capyBeam();
      syncDuelBars();
      showToast('🛡️ Здоровье полностью восстановлено!');
    });
    document.getElementById('quest-card').addEventListener('click', () => {
      if (state.questWins < 10) {
        return showToast(`⚔️ Победите ещё ${10 - state.questWins} ботов, чтобы забрать +2 500 🟢!`);
      }
      state.gems += 2500;
      state.questWins = 0;
      sfx.fanfare();
      showToast('🟢 +2 500 изумрудов за ежедневный квест!');
      saveState();
      renderAll();
    });

    document.getElementById('tab-inventory').addEventListener('click', (e) => {
      const slotBox = e.target.closest('[data-slot]');
      if (slotBox) {
        const hammerCost = 250;
        if (state.hammers < hammerCost) {
          return showToast(`🔨 Нужно ${hammerCost} молотов кузницы (добудьте во вкладке «Добыча»)!`);
        }
        state.hammers -= hammerCost;
        const slotId = slotBox.dataset.slot;
        if (slotId === 'paw') state.capyStars += 1;
        const newLvl = (state.equipped[slotId] ? state.equipped[slotId].level : state.level) + 25;
        state.equipped[slotId] = makeTopItem(slotId, newLvl, slotId === 'paw' ? 'capy' : 'divine', state.capyStars);
        sfx.capyBeam();
        showToast(`✨ ${state.equipped[slotId].name} прокачан до Ур. ${newLvl} (-${hammerCost} 🔨)!`);
        saveState();
        renderAll();
        return;
      }
      const bagBox = e.target.closest('[data-bag-uid]');
      if (bagBox) {
        const idx = state.bag.findIndex((i) => i.uid === bagBox.dataset.bagUid);
        if (idx !== -1) {
          const item = state.bag.splice(idx, 1)[0];
          const prev = state.equipped[item.slot];
          if (item.slot === 'paw') {
            item.name = `Золотая Капибара ★${state.capyStars}`;
          }
          state.equipped[item.slot] = item;
          if (prev) state.bag.push(prev);
          sfx.capyBeam();
          showToast(`⚡ Надето: ${item.name} (Ур. ${item.level})`);
          saveState();
          renderAll();
        }
      }
    });

    document.getElementById('btn-burn-items').addEventListener('click', () => {
      if (!state.bag.length) return showToast('Сокровищница уже чиста!');
      const gain = state.bag.length * 250000; state.bag = []; state.coins += gain;
      sfx.fanfare(); showToast(`🔥 Переплавлено: +${fmt(gain)} 🪙`); saveState(); renderAll();
    });
    document.getElementById('btn-forge-equipped').addEventListener('click', () => {
      const hammerCost = 2000;
      if (state.hammers < hammerCost) {
        return showToast(`🔨 Нужно ${fmt(hammerCost)} молотов кузницы!`);
      }
      state.hammers -= hammerCost;
      state.capyStars += 1;
      ALL_SLOTS.forEach((s) => {
        state.equipped[s.id] = makeTopItem(s.id, state.equipped[s.id].level + 50, s.id === 'paw' ? 'capy' : 'divine', state.capyStars);
      });
      sfx.fanfare(); showToast('⚒️ Все вещи и Золотая Капибара усилены на +50 Ур. (-2 000 🔨)!'); saveState(); renderAll();
    });
    document.getElementById('btn-gem-forge').addEventListener('click', () => {
      if (state.gems < 100) return showToast('Нужно 100 🟢');
      state.gems -= 100;
      const pick = ALL_SLOTS[Math.floor(Math.random() * ALL_SLOTS.length)];
      const forged = makeTopItem(pick.id, state.level + 75, pick.id === 'paw' ? 'capy' : 'divine');
      state.bag.unshift(forged); sfx.capyBeam(); showToast(`💎 Выковано: ${forged.name} (Ур. ${forged.level})!`); saveState(); renderAll();
    });
    document.getElementById('btn-equip-best').addEventListener('click', () => {
      let count = 0;
      ALL_SLOTS.forEach((s) => {
        let bestIdx = -1, bestPow = state.equipped[s.id] ? state.equipped[s.id].power : 0;
        state.bag.forEach((it, idx) => { if (it.slot === s.id && it.power > bestPow) { bestPow = it.power; bestIdx = idx; } });
        if (bestIdx !== -1) { const chosen = state.bag.splice(bestIdx, 1)[0]; if (state.equipped[s.id]) state.bag.push(state.equipped[s.id]); state.equipped[s.id] = chosen; count++; }
      });
      sfx.fanfare(); showToast(count > 0 ? `⚡ Надето лучших вещей: ${count}!` : 'Уже надеты самые лучшие вещи!'); saveState(); renderAll();
    });

    document.getElementById('btn-raid-clan-boss').addEventListener('click', () => { state.modeIndex = 2; switchTab('lobby'); startDuel(true); });
    document.getElementById('btn-collect-clan-tribute').addEventListener('click', () => {
      state.coins += 3000000; state.gems += 5000; state.trophies += 2500;
      state.clanMessages.unshift({ author: '[БОТ] Сэр Гром-Бастион', text: 'Глава #1, боты передали вам 3M 🪙 и +2 500 кубков!' });
      state.clanMessages = state.clanMessages.slice(0, 10);
      sfx.fanfare(); showToast('👑 Дань с ботов собрана: +3M 🪙 и +5 000 🟢!'); saveState(); renderAll();
    });
    document.getElementById('btn-cheer-bots').addEventListener('click', () => {
      const bot = CLAN_BOTS[Math.floor(Math.random() * CLAN_BOTS.length)];
      state.trophies += 1000;
      state.clanMessages.unshift({ author: bot.name, text: 'Так точно, Глава #1! Идём в бой во славу Золотой Капибары!' });
      state.clanMessages = state.clanMessages.slice(0, 10);
      sfx.capyBeam(); saveState(); renderClans(); renderHUD();
    });
    document.getElementById('btn-vip-supply').addEventListener('click', () => { state.coins += 5000000; state.gems += 10000; sfx.fanfare(); showToast('👑 +5M 🪙 и +10 000 🟢!'); saveState(); renderAll(); });
    document.getElementById('btn-upgrade-capy').addEventListener('click', () => {
      if (state.gems < 250) return showToast('Нужно 250 🟢');
      state.gems -= 250; state.capyStars += 1;
      state.equipped.paw = makeTopItem('paw', state.equipped.paw.level + 100, 'capy', state.capyStars);
      sfx.capyBeam(); showToast(`🦫 Золотая Капибара пробуждена до ★${state.capyStars}!`); saveState(); renderAll();
    });
    document.getElementById('btn-buy-divine-chest').addEventListener('click', () => {
      if (state.coins < 50000) return showToast('Нужно 50K 🪙');
      state.coins -= 50000;
      const pick = ALL_SLOTS[Math.floor(Math.random() * ALL_SLOTS.length)];
      const item = makeTopItem(pick.id, state.level + 100, pick.id === 'paw' ? 'capy' : 'divine', state.capyStars);
      state.bag.unshift(item); sfx.fanfare(); showToast(`👑 Выпал реликт: ${item.name} (Ур. ${item.level})!`); saveState(); renderAll();
    });
    document.getElementById('btn-buy-lvl-scroll').addEventListener('click', () => {
      if (state.coins < 100000) return showToast('Нужно 100K 🪙');
      state.coins -= 100000;
      state.level += 250;
      ALL_SLOTS.forEach((s) => { state.equipped[s.id] = makeTopItem(s.id, state.level, s.id === 'paw' ? 'capy' : 'divine', state.capyStars); });
      sfx.fanfare(); showToast(`⚡ Вы и все вещи теперь ${state.level} уровня!`); saveState(); renderAll();
    });
    document.getElementById('skills-tree-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-up-skill]');
      if (!btn) return;
      const id = btn.dataset.upSkill;
      const sk = SKILL_BRANCHES.find((x) => x.id === id);
      if (!sk) return;
      const rank = state.skills[id] || 0;
      const cost = Math.round(sk.baseCost * (1 + rank * 0.04));
      if (state.coins < cost) return showToast(`Нужно ${fmt(cost)} 🪙!`);
      state.coins -= cost;
      state.skills[id] = rank + 5;
      sfx.capyBeam();
      showToast(`🌿 ${sk.name}: Ранг ${state.skills[id]}!`);
      saveState();
      renderAll();
    });
    document.getElementById('btn-boost-all-skills').addEventListener('click', () => {
      SKILL_BRANCHES.forEach((s) => { state.skills[s.id] = (state.skills[s.id] || 0) + 25; });
      sfx.fanfare(); showToast('🌿 Все таланты усилены на +25!'); saveState(); renderAll();
    });
    document.getElementById('btn-claim-mine').addEventListener('click', () => {
      state.coins += 2500000; state.gems += 2000; state.hammers += 5000;
      sfx.fanfare(); showToast('⛏️ Добыча: +2.5M 🪙, +2 000 🟢, +5 000 🔨!'); saveState(); renderAll();
    });
    document.getElementById('tab-earn').addEventListener('click', (e) => {
      if (e.target.id === 'btn-mine-capy-card' || e.target.id === 'btn-mine-clan-card') document.getElementById('btn-claim-mine').click();
    });
  }

  function init() {
    document.getElementById('castle-scenery').innerHTML = renderCastleScenerySVG();
    document.getElementById('lobby-knight').innerHTML = renderKnightSVG('lobby_k');
    document.getElementById('lobby-capybara').innerHTML = renderGoldenCapybaraSVG('lobby_c');
    document.getElementById('inv-knight-preview').innerHTML = renderKnightSVG('inv_k');
    document.getElementById('inv-capybara-preview').innerHTML = renderGoldenCapybaraSVG('inv_c');
    bindEvents(); renderAll(); resizeSnow();
    requestAnimationFrame(tickSnow);
    requestAnimationFrame(combatLoop);
    if (state.autoBattle) setTimeout(() => startDuel(false), 600);
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
