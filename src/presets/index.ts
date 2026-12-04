import type { Design } from '../core';

/** Built-in builds. Difficulty is not set by hand: the app rates each one from its tiles. */
export interface Preset {
  id: string;
  emoji: string;
  design: Design;
}

export const PRESETS: Preset[] = [
  // ── Level 1 · 3–4 歲 ───────────────────────────────────────────
  {
    id: 'cube',
    emoji: '🎁',
    design: {
      name: '神秘禮物盒',
      description: '六塊正方形，砌一個有蓋嘅盒仔。',
      modules: [{ id: 'cube', type: 'box', label: '禮物盒', pos: [0, 0], size: [1, 1, 1], floor: true, color: ['red'], roof: 'flat', roofColor: 'yellow' }],
    },
  },
  {
    id: 'tetra',
    emoji: '🔺',
    design: {
      name: '三角金字塔',
      description: '四塊三角形，邊對邊黐埋就變成金字塔。',
      modules: [{ id: 'tetra', type: 'gem', label: '金字塔', pos: [0, 0], shape: 'tetra', color: ['yellow', 'orange', 'yellow', 'orange'] }],
    },
  },
  {
    id: 'tent',
    emoji: '⛺',
    design: {
      name: '露營帳篷',
      description: '用三角形同正方形砌一個帳篷。',
      modules: [{ id: 'tent', type: 'tent', label: '帳篷', pos: [0, 0], length: 2, color: 'orange' }],
    },
  },
  {
    id: 'hut',
    emoji: '🛖',
    design: {
      name: '尖頂小屋',
      description: '四面牆加一個尖尖屋頂。',
      modules: [{ id: 'hut', type: 'tower', label: '小屋', pos: [0, 0], height: 1, color: 'green', roof: 'pyramid', roofColor: 'red' }],
    },
  },

  // ── Level 2 · 4–5 歲 ───────────────────────────────────────────
  {
    id: 'house',
    emoji: '🏠',
    design: {
      name: '溫暖小屋',
      description: '有門口同兩條屋脊嘅大屋頂。',
      modules: [
        { id: 'house', type: 'box', label: '小屋', pos: [0, 0], size: [2, 2, 1], color: 'yellow', roof: 'gable', roofColor: 'red', doors: [{ side: 'front', at: 0 }] },
      ],
    },
  },
  {
    id: 'rocket',
    emoji: '🚀',
    design: {
      name: '太空火箭',
      description: '尖尖火箭頭加四隻尾翼，準備升空！',
      modules: [
        { id: 'rocket', type: 'tower', label: '火箭', pos: [0, 0], height: 3, color: ['red', 'yellow', 'blue'], roof: 'spire', roofColor: 'red', fins: true, finColor: 'orange' },
      ],
    },
  },
  {
    id: 'diamond',
    emoji: '💎',
    design: {
      name: '閃亮鑽石',
      description: '八塊三角形砌成一粒鑽石，要一圈一圈咁砌。',
      modules: [{ id: 'gem', type: 'gem', label: '鑽石', pos: [0, 0], shape: 'octa', color: ['blue', 'clear', 'purple', 'clear'] }],
    },
  },
  {
    id: 'bridge',
    emoji: '🌉',
    design: {
      name: '拱橋',
      description: '兩座高橋墩，上面搭一條橋，小車可以喺下面穿過。',
      modules: [
        { id: 'pierL', type: 'tower', label: '左橋墩', pos: [0, 0], height: 2, roof: 'none', color: 'blue' },
        { id: 'pierR', type: 'tower', label: '右橋墩', pos: [2, 0], height: 2, roof: 'none', color: 'blue' },
        { id: 'deck', type: 'slab', label: '橋面', pos: [0, 0], size: [3, 1], color: 'yellow' },
      ],
    },
  },

  // ── Level 3 · 5–6 歲 ───────────────────────────────────────────
  {
    id: 'rainbow-tower',
    emoji: '🌈',
    design: {
      name: '彩虹高塔',
      description: '一層一個顏色，砌到好高好高！',
      modules: [
        { id: 'tower', type: 'box', label: '彩虹塔', pos: [0, 0], size: [1, 1, 5], color: ['red', 'orange', 'yellow', 'green', 'blue'], roof: 'pyramid', roofColor: 'purple' },
      ],
    },
  },
  {
    id: 'two-storey',
    emoji: '🏡',
    design: {
      name: '兩層高洋房',
      description: '有樓板、有窗、有大屋頂嘅兩層屋。',
      modules: [
        { id: 'villa', type: 'box', label: '洋房', pos: [0, 0], size: [3, 2, 2], floors: true, windows: true, color: ['yellow', 'orange'], roof: 'gable', roofColor: 'red', doors: [{ side: 'front', at: 1 }] },
      ],
    },
  },
  {
    id: 'lighthouse',
    emoji: '🗼',
    design: {
      name: '六角燈塔',
      description: '六面牆圍成六角形，頂上有尖尖燈罩。',
      modules: [{ id: 'light', type: 'hexTower', label: '燈塔', pos: [0, 0], height: 4, floor: true, color: ['red', 'clear', 'red', 'clear'], roof: 'spire', roofColor: 'yellow' }],
    },
  },
  {
    id: 'step-pyramid',
    emoji: '🏜️',
    design: {
      name: '階梯金字塔',
      description: '兩層大平台，頂上有四個小金字塔。',
      modules: [
        { id: 'base', type: 'box', label: '大平台', pos: [0, 0], size: [4, 4, 1], color: 'yellow', roof: 'flat', roofColor: 'orange' },
        { id: 'mid', type: 'box', label: '中平台', pos: [1, 1], size: [2, 2, 1], color: 'yellow', roof: 'flat', roofColor: 'orange' },
        { id: 'p1', type: 'box', label: '小金字塔', pos: [1, 1], size: [1, 1, 0], roof: 'pyramid', roofColor: 'yellow' },
        { id: 'p2', type: 'box', label: '小金字塔', pos: [2, 1], size: [1, 1, 0], roof: 'pyramid', roofColor: 'yellow' },
        { id: 'p3', type: 'box', label: '小金字塔', pos: [1, 2], size: [1, 1, 0], roof: 'pyramid', roofColor: 'yellow' },
        { id: 'p4', type: 'box', label: '小金字塔', pos: [2, 2], size: [1, 1, 0], roof: 'pyramid', roofColor: 'yellow' },
      ],
    },
  },
  {
    id: 'town',
    emoji: '🏘️',
    design: {
      name: '迷你小鎮',
      description: '兩間屋加一座鐘樓，砌一條小街。',
      modules: [
        { id: 'h1', type: 'box', label: '紅屋頂屋', pos: [0, 0], size: [2, 1, 1], color: 'blue', roof: 'gable', roofColor: 'red', doors: [{ side: 'front', at: 1 }] },
        { id: 'h2', type: 'box', label: '高屋', pos: [3, 0], size: [1, 1, 2], color: 'green', roof: 'pyramid', roofColor: 'orange', doors: [{ side: 'front', at: 0 }], windows: true },
        { id: 'clock', type: 'tower', label: '鐘樓', pos: [5, 0], height: 3, color: ['yellow', 'yellow', 'clear'], roof: 'spire', roofColor: 'purple' },
      ],
    },
  },

  // ── Level 4 · 6–8 歲 ───────────────────────────────────────────
  {
    id: 'football',
    emoji: '⚽',
    design: {
      name: '三角形足球',
      description: '二十塊三角形砌成一個波！每一圈都要扶穩先砌下一圈。',
      modules: [{ id: 'ball', type: 'gem', label: '足球', pos: [0, 0], shape: 'icosa', color: ['blue', 'yellow', 'green', 'red', 'purple'] }],
    },
  },
  {
    id: 'castle',
    emoji: '🏰',
    design: {
      name: '公主城堡',
      description: '四座塔樓用城牆連埋一齊，前面有城門。',
      modules: [
        { id: 'tBL', type: 'tower', label: '左後塔樓', pos: [0, 0], height: 3, color: ['purple', 'purple', 'pink'], roof: 'spire', roofColor: 'pink' },
        { id: 'tBR', type: 'tower', label: '右後塔樓', pos: [3, 0], height: 3, color: ['purple', 'purple', 'pink'], roof: 'spire', roofColor: 'pink' },
        { id: 'tFL', type: 'tower', label: '左前塔樓', pos: [0, 3], height: 3, color: ['purple', 'purple', 'pink'], roof: 'pyramid', roofColor: 'pink' },
        { id: 'tFR', type: 'tower', label: '右前塔樓', pos: [3, 3], height: 3, color: ['purple', 'purple', 'pink'], roof: 'pyramid', roofColor: 'pink' },
        { id: 'wBack', type: 'wall', label: '後城牆', pos: [1, 0], axis: 'x', length: 2, height: 2, color: 'blue' },
        { id: 'wLeft', type: 'wall', label: '左城牆', pos: [0, 1], axis: 'z', length: 2, height: 2, color: 'blue' },
        { id: 'wRight', type: 'wall', label: '右城牆', pos: [4, 1], axis: 'z', length: 2, height: 2, color: 'blue' },
        { id: 'wFront', type: 'wall', label: '城門', pos: [1, 4], axis: 'x', length: 2, height: 2, gate: 0, color: ['blue', 'yellow'] },
      ],
    },
  },
  {
    id: 'cathedral',
    emoji: '⛪',
    design: {
      name: '雙塔大教堂',
      description: '長長嘅大堂、兩座尖塔，後面仲有一個半圓殿。',
      modules: [
        { id: 'nave', type: 'box', label: '大堂', pos: [0, 2], size: [2, 5, 2], windows: true, color: ['blue', 'clear'], roof: 'gable', gableAxis: 'z', roofColor: 'purple', doors: [{ side: 'front', at: 0 }, { side: 'front', at: 1 }] },
        { id: 'towerL', type: 'tower', label: '左尖塔', pos: [-1, 6], height: 4, color: ['blue', 'blue', 'clear', 'blue'], roof: 'spire', roofColor: 'purple' },
        { id: 'towerR', type: 'tower', label: '右尖塔', pos: [2, 6], height: 4, color: ['blue', 'blue', 'clear', 'blue'], roof: 'spire', roofColor: 'purple' },
        { id: 'apse', type: 'box', label: '後殿', pos: [0, 0], size: [2, 2, 2], color: 'blue', roof: 'crown', roofColor: 'yellow' },
      ],
    },
  },

  {
    id: 'twin-towers',
    emoji: '🌆',
    design: {
      name: '雙子塔天橋',
      description: '兩座四層高大廈，頂層用天橋連埋，再加尖頂。',
      modules: [
        { id: 'tA', type: 'box', label: '左大廈', pos: [0, 0], size: [2, 1, 4], floors: true, windows: true, color: ['blue', 'clear', 'blue', 'clear'], roof: 'flat', roofColor: 'purple' },
        { id: 'tB', type: 'box', label: '右大廈', pos: [4, 0], size: [2, 1, 4], floors: true, windows: true, color: ['blue', 'clear', 'blue', 'clear'], roof: 'flat', roofColor: 'purple' },
        { id: 'sky', type: 'slab', label: '天橋', pos: [2, 0], y: 4, size: [2, 1], color: 'yellow' },
        { id: 'capA', type: 'tower', label: '左尖頂', pos: [0, 0], height: 1, color: 'purple', roof: 'spire', roofColor: 'yellow' },
        { id: 'capB', type: 'tower', label: '右尖頂', pos: [5, 0], height: 1, color: 'purple', roof: 'spire', roofColor: 'yellow' },
      ],
    },
  },

  // ── Level 5 · 8 歲以上 ─────────────────────────────────────────
  {
    id: 'space-base',
    emoji: '🛰️',
    design: {
      name: '月球太空基地',
      description: '兩個圓頂基地、六角控制塔、發射架同火箭，用走廊連埋。',
      modules: [
        { id: 'dome1', type: 'gem', label: '左圓頂', pos: [0, 0], shape: 'icosa', color: ['clear', 'blue'] },
        { id: 'dome2', type: 'gem', label: '右圓頂', pos: [7, 0], shape: 'icosa', color: ['clear', 'purple'] },
        { id: 'hall', type: 'box', label: '走廊', pos: [3, 0], size: [3, 1, 1], color: 'yellow', roof: 'flat', roofColor: 'yellow', doors: [{ side: 'front', at: 1 }] },
        { id: 'control', type: 'hexTower', label: '控制塔', pos: [3, 2], height: 3, floor: true, color: ['blue', 'clear', 'blue'], roof: 'flat', roofColor: 'red' },
        { id: 'gantry', type: 'box', label: '發射架', pos: [7, 3], size: [1, 1, 4], color: ['orange', 'yellow'], roof: 'flat', roofColor: 'orange' },
        { id: 'rocket', type: 'tower', label: '火箭', pos: [9, 3], height: 3, color: ['red', 'clear', 'red'], roof: 'spire', roofColor: 'red', fins: true, finColor: 'yellow' },
      ],
    },
  },
  {
    id: 'skyscraper',
    emoji: '🏙️',
    design: {
      name: '摩天大樓',
      description: '大正方形做基座，三層玻璃大樓，頂上四支尖塔。要大人幫手扶。',
      modules: [
        { id: 'podium', type: 'box', label: '基座', pos: [0, 0], size: [4, 4, 2], big: true, color: 'blue', roof: 'flat', roofColor: 'blue', doors: [{ side: 'front', at: 0 }] },
        { id: 'tower', type: 'box', label: '大樓', pos: [1, 1], size: [2, 2, 3], floors: true, color: ['clear', 'blue', 'clear'], roof: 'flat', roofColor: 'purple' },
        { id: 's1', type: 'tower', label: '尖塔', pos: [1, 1], height: 1, color: 'purple', roof: 'spire', roofColor: 'yellow' },
        { id: 's2', type: 'tower', label: '尖塔', pos: [2, 1], height: 1, color: 'purple', roof: 'spire', roofColor: 'yellow' },
        { id: 's3', type: 'tower', label: '尖塔', pos: [1, 2], height: 1, color: 'purple', roof: 'spire', roofColor: 'yellow' },
        { id: 's4', type: 'tower', label: '尖塔', pos: [2, 2], height: 1, color: 'purple', roof: 'spire', roofColor: 'yellow' },
      ],
    },
  },
  {
    id: 'grand-castle',
    emoji: '👑',
    design: {
      name: '皇家大城堡',
      description: '四角塔樓、三層高城牆、雙塔城門，中間主堡頂上仲有五座尖塔。超過二百塊，係真正嘅大師挑戰！',
      modules: [
        { id: 'cBL', type: 'tower', label: '左後角樓', pos: [0, 0], height: 4, color: ['purple', 'purple', 'pink', 'purple'], roof: 'spire', roofColor: 'pink' },
        { id: 'cBR', type: 'tower', label: '右後角樓', pos: [6, 0], height: 4, color: ['purple', 'purple', 'pink', 'purple'], roof: 'spire', roofColor: 'pink' },
        { id: 'cFL', type: 'tower', label: '左前角樓', pos: [0, 6], height: 4, color: ['purple', 'purple', 'pink', 'purple'], roof: 'spire', roofColor: 'pink' },
        { id: 'cFR', type: 'tower', label: '右前角樓', pos: [6, 6], height: 4, color: ['purple', 'purple', 'pink', 'purple'], roof: 'spire', roofColor: 'pink' },
        { id: 'wBack', type: 'wall', label: '後城牆', pos: [1, 0], axis: 'x', length: 5, height: 3, color: ['blue', 'blue', 'green'] },
        { id: 'wLeft', type: 'wall', label: '左城牆', pos: [0, 1], axis: 'z', length: 5, height: 3, color: ['blue', 'blue', 'green'] },
        { id: 'wRight', type: 'wall', label: '右城牆', pos: [7, 1], axis: 'z', length: 5, height: 3, color: ['blue', 'blue', 'green'] },
        { id: 'wFront', type: 'wall', label: '前城牆', pos: [1, 7], axis: 'x', length: 5, height: 3, gate: 2, color: ['blue', 'blue', 'green'] },
        { id: 'gateL', type: 'tower', label: '城門左塔', pos: [2, 7], height: 4, color: ['yellow', 'yellow', 'orange', 'yellow'], roof: 'pyramid', roofColor: 'red' },
        { id: 'gateR', type: 'tower', label: '城門右塔', pos: [4, 7], height: 4, color: ['yellow', 'yellow', 'orange', 'yellow'], roof: 'pyramid', roofColor: 'red' },
        { id: 'keep', type: 'box', label: '主堡', pos: [2, 2], size: [3, 3, 3], floors: true, windows: true, color: ['blue', 'purple', 'blue'], roof: 'flat', roofColor: 'purple', doors: [{ side: 'front', at: 1 }] },
        { id: 'kC', type: 'tower', label: '中央尖塔', pos: [3, 3], height: 2, color: 'pink', roof: 'spire', roofColor: 'yellow' },
        { id: 'k1', type: 'box', label: '小尖頂', pos: [2, 2], size: [1, 1, 0], roof: 'pyramid', roofColor: 'pink' },
        { id: 'k2', type: 'box', label: '小尖頂', pos: [4, 2], size: [1, 1, 0], roof: 'pyramid', roofColor: 'pink' },
        { id: 'k3', type: 'box', label: '小尖頂', pos: [2, 4], size: [1, 1, 0], roof: 'pyramid', roofColor: 'pink' },
        { id: 'k4', type: 'box', label: '小尖頂', pos: [4, 4], size: [1, 1, 0], roof: 'pyramid', roofColor: 'pink' },
      ],
    },
  },
  // ── Level 6 傳奇 · 10 歲以上 / 一家人合作 ───────────────────────
  {
    id: 'fairy-castle',
    emoji: '🏯',
    design: {
      name: '童話夢幻城堡',
      description: '大正方形砌成城台，四角係扭紋尖塔；三層主堡有樓板同窗，屋頂再豎起五角扭紋塔同四座小尖塔，前面有大樓梯同門樓。',
      modules: [
        { id: 'base', type: 'box', label: '城台', pos: [0, 0], size: [8, 6, 2], big: true, color: 'blue', roof: 'flat', roofColor: 'clear' },
        { id: 'stairs', type: 'stairs', label: '大樓梯', pos: [3, 6], axis: 'z', steps: 2, width: 2, rise: '-', color: ['yellow', 'orange'] },
        { id: 'twBL', type: 'twistTower', label: '左後扭紋塔', pos: [0, 0], sides: 4, layers: 4, color: ['pink', 'purple'], roof: 'spire', roofColor: 'yellow' },
        { id: 'twBR', type: 'twistTower', label: '右後扭紋塔', pos: [6, 0], sides: 4, layers: 4, color: ['pink', 'purple'], roof: 'spire', roofColor: 'yellow' },
        { id: 'twFL', type: 'twistTower', label: '左前扭紋塔', pos: [0, 4], sides: 4, layers: 3, color: ['purple', 'pink'], roof: 'spire', roofColor: 'yellow' },
        { id: 'twFR', type: 'twistTower', label: '右前扭紋塔', pos: [6, 4], sides: 4, layers: 3, color: ['purple', 'pink'], roof: 'spire', roofColor: 'yellow' },
        { id: 'keep', type: 'box', label: '主堡', pos: [2, 1], size: [4, 3, 3], floors: true, windows: true, color: ['purple', 'pink', 'purple'], roof: 'flat', roofColor: 'purple', doors: [{ side: 'front', at: 1 }, { side: 'front', at: 2 }] },
        { id: 'crownTwist', type: 'twistTower', label: '五角主塔', pos: [3, 1], sides: 5, layers: 3, color: ['yellow', 'clear', 'yellow'], roof: 'pyramid', roofColor: 'pink' },
        { id: 'sBL', type: 'tower', label: '小尖塔', pos: [2, 1], height: 2, color: 'pink', roof: 'spire', roofColor: 'purple' },
        { id: 'sBR', type: 'tower', label: '小尖塔', pos: [5, 1], height: 2, color: 'pink', roof: 'spire', roofColor: 'purple' },
        { id: 'sFL', type: 'tower', label: '小尖塔', pos: [2, 3], height: 1, color: 'pink', roof: 'spire', roofColor: 'purple' },
        { id: 'sFR', type: 'tower', label: '小尖塔', pos: [5, 3], height: 1, color: 'pink', roof: 'spire', roofColor: 'purple' },
        { id: 'gateL', type: 'tower', label: '門樓左', pos: [2, 4], height: 2, color: 'blue', roof: 'pyramid', roofColor: 'yellow' },
        { id: 'gateR', type: 'tower', label: '門樓右', pos: [5, 4], height: 2, color: 'blue', roof: 'pyramid', roofColor: 'yellow' },
      ],
    },
  },
  {
    id: 'future-city',
    emoji: '🌃',
    design: {
      name: '未來城市',
      description: '六層玻璃大廈頂住扭紋天線，天橋連去隔籬大廈嘅六角控制塔；仲有六角扭紋地標塔、大商場、屋頂小屋、樓梯廣場同兩個圓頂。',
      modules: [
        { id: 'towerA', type: 'box', label: '玻璃大廈', pos: [0, 0], size: [2, 2, 6], floors: true, windows: true, color: ['blue', 'clear'], roof: 'flat', roofColor: 'blue' },
        { id: 'antenna', type: 'twistTower', label: '扭紋天線', pos: [0, 0], sides: 4, layers: 2, color: 'clear', roof: 'pyramid', roofColor: 'red' },
        { id: 'towerB', type: 'box', label: '紫色大廈', pos: [4, 0], size: [2, 2, 4], floors: true, windows: true, color: ['purple', 'clear'], roof: 'flat', roofColor: 'purple' },
        { id: 'sky', type: 'slab', label: '天橋', pos: [2, 0], y: 4, size: [2, 2], color: 'yellow' },
        { id: 'control', type: 'hexTower', label: '控制塔', pos: [4, 0], height: 2, color: ['clear', 'blue'], roof: 'flat', roofColor: 'red' },
        { id: 'landmark', type: 'twistTower', label: '地標扭紋塔', pos: [8, 0], sides: 6, layers: 5, color: ['red', 'orange', 'yellow', 'green', 'blue'], roof: 'spire', roofColor: 'purple' },
        { id: 'mall', type: 'box', label: '商場', pos: [0, 4], size: [6, 2, 2], big: true, color: 'yellow', roof: 'flat', roofColor: 'orange' },
        { id: 'shop1', type: 'box', label: '屋頂小屋', pos: [0, 4], size: [2, 1, 1], color: 'green', roof: 'gable', roofColor: 'red' },
        { id: 'shop2', type: 'box', label: '屋頂小屋', pos: [4, 5], size: [2, 1, 1], color: 'green', roof: 'gable', roofColor: 'red' },
        { id: 'garden', type: 'tower', label: '花園塔', pos: [3, 4], height: 1, color: 'green', roof: 'pyramid', roofColor: 'green' },
        { id: 'plaza', type: 'stairs', label: '樓梯廣場', pos: [6, 4], axis: 'x', steps: 2, width: 2, rise: '-', color: ['orange', 'yellow'] },
        { id: 'dome1', type: 'gem', label: '圓頂', pos: [9, 4], shape: 'icosa', color: ['clear', 'blue'] },
        { id: 'dome2', type: 'gem', label: '圓頂', pos: [0, 7], shape: 'icosa', color: ['clear', 'green'] },
        { id: 'hall', type: 'box', label: '展覽館', pos: [3, 7], size: [4, 2, 1], color: 'blue', roof: 'gable', gableAxis: 'x', roofColor: 'clear', doors: [{ side: 'front', at: 1 }] },
      ],
    },
  },
  {
    id: 'temple',
    emoji: '🛕',
    design: {
      name: '金字塔神殿',
      description: '四層階梯金字塔，正面一條大樓梯由地面一路行上神殿；四角有扭紋方尖碑守護。',
      modules: [
        { id: 't1', type: 'box', label: '第一層', pos: [0, 0], size: [8, 8, 2], big: true, color: 'yellow', roof: 'flat', roofColor: 'yellow' },
        { id: 't2', type: 'box', label: '第二層', pos: [1, 1], size: [6, 6, 1], color: 'orange', roof: 'flat', roofColor: 'orange' },
        { id: 't3', type: 'box', label: '第三層', pos: [2, 2], size: [4, 4, 1], color: 'yellow', roof: 'flat', roofColor: 'yellow' },
        { id: 't4', type: 'box', label: '第四層', pos: [3, 3], size: [2, 2, 1], color: 'orange', roof: 'flat', roofColor: 'orange' },
        { id: 'shrine', type: 'box', label: '神殿', pos: [3, 3], size: [2, 2, 2], windows: true, color: ['red', 'clear'], roof: 'gable', gableAxis: 'z', roofColor: 'yellow', doors: [{ side: 'front', at: 0 }] },
        { id: 's1', type: 'stairs', label: '地面樓梯', pos: [3, 8], axis: 'z', steps: 2, width: 2, rise: '-', color: 'red' },
        { id: 's2', type: 'stairs', label: '第二段樓梯', pos: [3, 7], axis: 'z', steps: 1, width: 2, color: 'red' },
        { id: 's3', type: 'stairs', label: '第三段樓梯', pos: [3, 6], axis: 'z', steps: 1, width: 2, color: 'red' },
        { id: 's4', type: 'stairs', label: '第四段樓梯', pos: [3, 5], axis: 'z', steps: 1, width: 2, color: 'red' },
        { id: 'o1', type: 'twistTower', label: '方尖碑', pos: [-3, -3], sides: 4, layers: 4, color: ['yellow', 'orange'], roof: 'pyramid', roofColor: 'red' },
        { id: 'o2', type: 'twistTower', label: '方尖碑', pos: [9, -3], sides: 4, layers: 4, color: ['yellow', 'orange'], roof: 'pyramid', roofColor: 'red' },
        { id: 'o3', type: 'twistTower', label: '方尖碑', pos: [-3, 9], sides: 4, layers: 4, color: ['yellow', 'orange'], roof: 'pyramid', roofColor: 'red' },
        { id: 'o4', type: 'twistTower', label: '方尖碑', pos: [9, 9], sides: 4, layers: 4, color: ['yellow', 'orange'], roof: 'pyramid', roofColor: 'red' },
      ],
    },
  },
  // ── Animals: shapes come from feature tiles (flaps) for beaks, ears, tails, wings ──
  {
    id: 'ducks',
    emoji: '🦆',
    design: {
      name: '鴨媽媽同鴨仔',
      description: '扁扁嘅橙色鴨嘴、翹起嘅尾巴、兩邊翼，後面仲跟住隻鴨仔。',
      modules: [
        { id: 'body', type: 'box', label: '鴨身', pos: [0, 0], size: [3, 2, 1], color: 'yellow', roof: 'flat', roofColor: 'yellow' },
        { id: 'head', type: 'box', label: '鴨頭', pos: [2, 0], size: [1, 2, 2], color: 'yellow', roof: 'flat', roofColor: 'yellow' },
        { id: 'bill1', type: 'flap', label: '鴨嘴', edge: [[3, 2, 0], [3, 2, 1]], toward: 'right', shape: 'square', color: 'orange' },
        { id: 'bill2', type: 'flap', label: '鴨嘴', edge: [[3, 2, 1], [3, 2, 2]], toward: 'right', shape: 'square', color: 'orange' },
        { id: 'tail1', type: 'flap', label: '尾巴', edge: [[0, 1, 0], [0, 1, 1]], toward: 'left', tilt: 45, color: 'yellow' },
        { id: 'tail2', type: 'flap', label: '尾巴', edge: [[0, 1, 1], [0, 1, 2]], toward: 'left', tilt: 45, color: 'yellow' },
        { id: 'wingL', type: 'flap', label: '翼', edge: [[1, 1, 0], [2, 1, 0]], toward: 'back', tilt: 30, shape: 'square', color: 'yellow' },
        { id: 'wingR', type: 'flap', label: '翼', edge: [[1, 1, 2], [2, 1, 2]], toward: 'front', tilt: 30, shape: 'square', color: 'yellow' },
        { id: 'foot1', type: 'flap', label: '鴨掌', edge: [[3, 0, 0], [3, 0, 1]], toward: 'right', color: 'orange' },
        { id: 'foot2', type: 'flap', label: '鴨掌', edge: [[3, 0, 1], [3, 0, 2]], toward: 'right', color: 'orange' },
        { id: 'kidBody', type: 'box', label: '鴨仔身', pos: [-4, 0], size: [2, 1, 1], color: 'yellow', roof: 'flat', roofColor: 'yellow' },
        { id: 'kidHead', type: 'box', label: '鴨仔頭', pos: [-3, 0], size: [1, 1, 1], color: 'yellow', roof: 'flat', roofColor: 'yellow' },
        { id: 'kidBill', type: 'flap', label: '鴨仔嘴', edge: [[-2, 1, 0], [-2, 1, 1]], toward: 'right', tilt: 25, color: 'orange' },
        { id: 'kidTail', type: 'flap', label: '鴨仔尾', edge: [[-4, 1, 0], [-4, 1, 1]], toward: 'left', tilt: 45, color: 'yellow' },
      ],
    },
  },
  {
    id: 'stegosaurus',
    emoji: '🦕',
    design: {
      name: '劍龍',
      description: '四隻腳企住，長頸、細頭，背脊一排尖尖骨板，尾巴向下垂。',
      modules: [
        { id: 'legBL', type: 'tower', label: '後腳', pos: [0, 0], height: 1, roof: 'none', color: 'green' },
        { id: 'legBR', type: 'tower', label: '後腳', pos: [0, 1], height: 1, roof: 'none', color: 'green' },
        { id: 'legFL', type: 'tower', label: '前腳', pos: [3, 0], height: 1, roof: 'none', color: 'green' },
        { id: 'legFR', type: 'tower', label: '前腳', pos: [3, 1], height: 1, roof: 'none', color: 'green' },
        { id: 'body', type: 'box', label: '身體', pos: [0, 0], size: [4, 2, 1], color: 'green', roof: 'flat', roofColor: 'green' },
        { id: 'neck', type: 'tower', label: '頸', pos: [3, 0], height: 1, roof: 'none', color: 'green' },
        { id: 'head', type: 'box', label: '頭', pos: [3, 0], size: [1, 1, 1], color: 'green', roof: 'flat', roofColor: 'green' },
        { id: 'snout', type: 'flap', label: '嘴', edge: [[4, 3, 0], [4, 3, 1]], toward: 'right', shape: 'square', color: 'green' },
        { id: 'tail', type: 'box', label: '尾巴', pos: [-1, 0], y: 1, size: [1, 1, 1], color: 'green', roof: 'flat', roofColor: 'green' },
        { id: 'tailTip', type: 'flap', label: '尾巴尖', edge: [[-1, 1, 0], [-1, 1, 1]], toward: 'left', tilt: -30, shape: 'triIso', color: 'green' },
        { id: 'plate1', type: 'flap', label: '骨板', edge: [[0, 2, 1], [1, 2, 1]], toward: 'up', color: 'orange' },
        { id: 'plate2', type: 'flap', label: '骨板', edge: [[1, 2, 1], [2, 2, 1]], toward: 'up', shape: 'triIso', color: 'orange' },
        { id: 'plate3', type: 'flap', label: '骨板', edge: [[2, 2, 1], [3, 2, 1]], toward: 'up', color: 'orange' },
      ],
    },
  },
  {
    id: 'cat',
    emoji: '🐱',
    design: {
      name: '貓咪',
      description: '大大個貓面向住你：綠色眼、粉紅鼻、兩隻尖耳仔，坐喺度翹起尾巴。',
      modules: [
        { id: 'body', type: 'box', label: '貓身', pos: [0, 0], size: [3, 2, 1], color: 'orange', roof: 'flat', roofColor: 'orange' },
        { id: 'legL', type: 'tower', label: '前腳', pos: [0, 2], height: 1, roof: 'none', color: 'orange' },
        { id: 'legR', type: 'tower', label: '前腳', pos: [2, 2], height: 1, roof: 'none', color: 'orange' },
        {
          id: 'head', type: 'box', label: '貓面', pos: [0, 2], size: [3, 1, 2], color: 'yellow', roof: 'flat', roofColor: 'yellow',
          paint: [
            { side: 'front', at: 0, level: 1, color: 'green' },
            { side: 'front', at: 2, level: 1, color: 'green' },
            { side: 'front', at: 1, level: 0, color: 'pink' },
          ],
        },
        { id: 'earL', type: 'flap', label: '耳仔', edge: [[0, 3, 3], [1, 3, 3]], toward: 'up', color: 'orange' },
        { id: 'earR', type: 'flap', label: '耳仔', edge: [[2, 3, 3], [3, 3, 3]], toward: 'up', color: 'orange' },
        { id: 'pawL', type: 'flap', label: '貓爪', edge: [[0, 0, 3], [1, 0, 3]], toward: 'front', color: 'pink' },
        { id: 'pawR', type: 'flap', label: '貓爪', edge: [[2, 0, 3], [3, 0, 3]], toward: 'front', color: 'pink' },
        { id: 'tail', type: 'flap', label: '尾巴', edge: [[3, 1, 0], [3, 1, 1]], toward: 'right', tilt: 55, shape: 'triIso', color: 'orange' },
      ],
    },
  },
  {
    id: 'cat-face',
    emoji: '😺',
    design: {
      name: '貓貓頭',
      description: '一個貓面：兩隻尖耳仔、綠色眼同粉紅鼻仔，最啱細路仔第一次砌動物。',
      modules: [
        {
          id: 'face', type: 'box', label: '貓面', pos: [0, 0], size: [3, 1, 2], color: 'orange', roof: 'flat', roofColor: 'orange',
          paint: [
            { side: 'front', at: 0, level: 1, color: 'green' },
            { side: 'front', at: 2, level: 1, color: 'green' },
            { side: 'front', at: 1, level: 0, color: 'pink' },
          ],
        },
        { id: 'earL', type: 'flap', label: '耳仔', edge: [[0, 2, 1], [1, 2, 1]], toward: 'up', color: 'orange' },
        { id: 'earR', type: 'flap', label: '耳仔', edge: [[2, 2, 1], [3, 2, 1]], toward: 'up', color: 'orange' },
      ],
    },
  },
  // ── Special pieces: window frames, arches, slides, car bases ────
  {
    id: 'car',
    emoji: '🚗',
    design: {
      name: '紅色小汽車',
      description: '用有輪嘅小車底座，加一個有窗嘅車廂。',
      modules: [{ id: 'car', type: 'vehicle', label: '小汽車', pos: [0, 0], dir: 'x', cab: true, color: 'red', roofColor: 'yellow' }],
    },
  },
  {
    id: 'archHouse',
    emoji: '🪟',
    design: {
      name: '拱門小屋',
      description: '大門係拱門片，二樓用中間鏤空嘅窗框片做窗。',
      modules: [{ id: 'house', type: 'box', label: '小屋', pos: [0, 0], size: [2, 1, 2], floor: true, floors: true, color: ['yellow', 'orange'], roof: 'gable', roofColor: 'red', windows: 'hollow', doors: [{ side: 'front', at: 0, style: 'arch' }] }],
    },
  },
  {
    id: 'slidePark',
    emoji: '🛝',
    design: {
      name: '滑梯樂園',
      description: '企喺高台上面，由兩邊有欄嘅滑梯片溜落嚟。',
      modules: [
        { id: 'tower', type: 'tower', label: '滑梯高台', pos: [0, 0], height: 2, color: ['blue', 'purple'], roof: 'flat', roofColor: 'yellow' },
        { id: 'steps', type: 'stairs', label: '樓梯', pos: [1, 0], axis: 'x', steps: 2, width: 1, color: 'green' },
        { id: 'slide', type: 'flap', label: '滑梯', edge: [[0, 2, 1], [1, 2, 1]], toward: 'front', tilt: -40, shape: 'slide', color: 'red' },
      ],
    },
  },
  {
    id: 'spiralPark',
    emoji: '🎡',
    design: {
      name: '旋轉滑梯塔',
      description: '行樓梯上高台，由圓孔平台溜入螺旋滑梯，一路轉落地面。',
      modules: [
        { id: 'tower', type: 'tower', label: '高台', pos: [0, 0], height: 2, color: ['purple', 'blue'], roof: 'flat', roofColor: 'yellow' },
        { id: 'spiral', type: 'spiralSlide', label: '旋轉滑梯', pos: [1, 0], height: 2, color: 'pink' },
        { id: 'steps', type: 'stairs', label: '樓梯', pos: [0, 1], axis: 'z', steps: 2, rise: '-', width: 1, color: 'green' },
      ],
    },
  },
  {
    id: 'roundWindowHouse',
    emoji: '⭕',
    design: {
      name: '圓窗小屋',
      description: '二樓用中間圓孔嘅圓孔片做圓窗，大門係拱門。',
      modules: [{ id: 'house', type: 'box', label: '小屋', pos: [0, 0], size: [2, 1, 2], floor: true, floors: true, color: ['green', 'blue'], roof: 'gable', roofColor: 'orange', windows: 'round', doors: [{ side: 'front', at: 1, style: 'arch' }] }],
    },
  },
];
