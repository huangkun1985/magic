import type { BuildStep, Issue, TileColor, TileKind } from '../core';
import type { Goal } from '../game/missions';

/**
 * Hong Kong Cantonese strings. Add zh-TW / zh-CN / en by copying this file with the same
 * shape (the `Locale` type below) and registering it in ./index.ts.
 */

const kindNames: Record<TileKind, string> = {
  square: '正方形',
  bigSquare: '大正方形',
  rect: '長方形',
  triEq: '三角形',
  triRight: '直角三角形',
  triIso: '長三角形',
  winSquare: '窗框片（中間鏤空）',
  winTri: '三角窗框片（鏤空）',
  arch: '拱門片',
  door: '門框片',
  slide: '滑梯片（兩邊有欄）',
  carBase: '小車底座（有輪）',
  holeSquare: '圓孔片（正方形，中間圓孔）',
  winGrid: '田字窗框片',
  winRect: '長窗框片（長方形鏤空）',
  quarter: '四分一圓片',
  spiral: '旋轉滑梯（圓孔平台＋螺旋管）',
};

const colorNames: Record<TileColor, string> = {
  red: '紅色',
  orange: '橙色',
  yellow: '黃色',
  green: '綠色',
  blue: '藍色',
  purple: '紫色',
  pink: '粉紅色',
  clear: '透明',
};

const num = ['零', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十'];
const n = (x: number) => (x <= 10 ? num[x] : String(x));
const ord = (x: number) => (x < 10 ? `第${['一', '二', '三', '四', '五', '六', '七', '八', '九'][x]}` : `第 ${x + 1} `);

function partsText(step: BuildStep): string {
  return step.parts.map((p) => `${n(p.n)}塊${colorNames[p.color]}${kindNames[p.kind]}`).join('、');
}

function stepText(step: BuildStep): string {
  const parts = partsText(step);
  switch (step.phase) {
    case 'floor':
      return step.group === 0
        ? `攞${parts}，平平哋鋪喺枱面做地板。`
        : `攞${parts}，平平哋蓋喺${ord(step.group - 1)}層頂，做上面一層嘅樓板。`;
    case 'shell':
      return `攞${parts}，三角形邊對邊黐埋，一圈一圈向上砌，慢慢合埋。`;
    case 'wall':
      return step.group === 0
        ? `攞${parts}，一塊接一塊企起身，圍住${step.newModule ? '做牆' : '繼續砌牆'}。`
        : `攞${parts}，疊喺${ord(step.group - 1)}層上面，砌${ord(step.group)}層牆。`;
    case 'slab':
      return `攞${parts}，平平哋擺上去，好似搭橋面咁。`;
    case 'roof':
      return step.parts.every((p) => p.kind === 'square' || p.kind === 'bigSquare')
        ? `攞${parts}，平平哋蓋住個頂。`
        : `攞${parts}，砌屋頂！尖尖嗰頭要靠埋一齊。`;
    case 'decor':
      return step.details?.length
        ? `攞${parts}，黐喺邊上做${step.details.join('、')}，留意要指向圖中嘅方向。`
        : `攞${parts}，加啲裝飾，令佢更加靚！`;
  }
}

function issueText(i: Issue, label: (id?: string) => string): string {
  const who = i.moduleId ? `「${label(i.moduleId)}」` : '';
  const p = i.params ?? {};
  switch (i.code) {
    case 'emptyDesign':
      return '設計入面乜都冇。';
    case 'unknownModule':
      return `${who}用咗唔識嘅積木類型（${p.type}）。`;
    case 'pointedRoofNeedsOneCell':
      return `${who}嘅尖頂只可以放喺 1×1 嘅格仔上面。`;
    case 'bigNeedsEven':
      return `${who}用大正方形，長、闊、高都要係雙數。`;
    case 'twistCap':
      return `${who}${p.sides} 邊嘅扭紋塔唔可以用呢種頂（${p.roof}）。`;
    case 'hexSpireTooShort':
      return `${who}嘅長三角形唔夠長，砌唔到六角尖頂。`;
    case 'stackOnPointed':
      return `${who}唔可以疊喺尖頂上面。`;
    case 'badTileSize':
      return `${who}有塊${kindNames[p.kind as TileKind]}尺寸對唔上，砌唔埋。`;
    case 'kindNotInBrand':
      return `呢個牌子冇${kindNames[p.kind as TileKind]}。`;
    case 'overlap':
      return `${who}同「${label(String(p.other))}」撞埋一齊。`;
    case 'flapEdge':
      return `${who}要黐喺一條一格長嘅邊上。`;
    case 'flapDirection':
      return `${who}要向外伸出，唔可以沿住條邊。`;
    case 'flapHidden':
      return `${who}貼住咗另一塊片，睇唔到，要向外伸出。`;
    case 'flapUnderground':
      return `${who}伸咗入地底。`;
    case 'tileClash':
      return `${who}同「${label(String(p.other))}」有兩塊片疊埋喺同一個位置。`;
    case 'crowdedEdge':
      return `有 ${p.n} 條邊黐住太多塊，磁力可能唔夠。`;
    case 'cantilever':
      return `${who}有塊平放嘅片得一邊黐住，好易跌落嚟。`;
    case 'longSpan':
      return `${who}中間有一段懸空太長，會跌落嚟，要加支柱或者縮短。`;
    case 'floating':
      return `${who}喺半空中，冇嘢托住。`;
    case 'flatBase':
      return `${who}得一幅牆，自己企唔穩，要同其他部分連埋。`;
    case 'overhang':
      return `${who}有一截懸空，重心唔喺下面撐住嘅位置，會跌落嚟。要喺下面加支撐，或者搬返上去。`;
    case 'unsupported':
      return `${who}下面冇嘢承托，會跌落嚟。`;
    case 'tipping':
      return `${who}重心太偏，好易冧。`;
    case 'tooTall':
      return `成品大約 ${p.cm} 厘米高，小朋友要大人幫手扶住。`;
    case 'notEnough':
      return `${kindNames[p.kind as TileKind]}唔夠：要 ${p.need} 塊，屋企得 ${p.have} 塊。`;
    case 'unitUnverified':
      return '呢個牌子嘅正方形邊長未核實，請喺家長設定度量一下。';
    case 'isoUnverified':
      return '長三角形嘅腰長未量度，尖頂高度可能有少少唔同。';
    default:
      return i.code;
  }
}

export const zhHK = {
  lang: 'zh-HK',
  speechLang: 'yue-Hant-HK',
  ttsLang: 'zh-HK',
  appName: '磁力片魔法師',
  tagline: '講出你想砌乜，我哋一齊砌出嚟！',
  webTagline: '揀一個作品跟住砌、玩遊戲，或者自己 DIY 砌！',
  askPlaceholder: '例如：我想要一個有兩座塔嘅城堡',
  askButton: '變出嚟！',
  micStart: '撳住講嘢',
  micListening: '聽緊…',
  micUnsupported: '呢個瀏覽器唔支援講嘢輸入，請用 Chrome 或者 Edge。',
  presetsTitle: '圖鑑：揀一個嚟砌',
  levelLabel: (level: number) => ['入門', '初級', '中級', '高級', '大師', '傳奇'][level - 1],
  ages: (ages: string) => `${ages} 歲`,
  allLevels: '全部',
  difficulty: '難度',
  levelHint: [
    '幾塊片，一步一兩塊',
    '一間屋、一架火箭',
    '有樓層、六角形、幾個部分',
    '足球、大教堂，要耐心',
    '過百塊嘅大工程，可以同大人一齊砌',
    '三四百塊嘅超級工程：扭紋塔、大樓梯、一層疊一層，一家人分工合作',
  ] as const,
  short: '屋企唔夠片',
  enough: '屋企夠片',
  inventoryQuick: '快速填寫（大約數量，請再核對）',
  inventorySizes: [
    { label: '細盒 ~60 塊', inv: { square: 32, bigSquare: 2, rect: 4, triEq: 12, triRight: 6, triIso: 4, winSquare: 6, winTri: 2, arch: 2, door: 2, slide: 2, carBase: 2, holeSquare: 6, winGrid: 2, winRect: 2, quarter: 4, spiral: 1 } },
    { label: '中盒 ~120 塊', inv: { square: 64, bigSquare: 4, rect: 8, triEq: 24, triRight: 12, triIso: 8, winSquare: 6, winTri: 2, arch: 2, door: 2, slide: 2, carBase: 2, holeSquare: 6, winGrid: 2, winRect: 2, quarter: 4, spiral: 1 } },
    { label: '大盒 ~250 塊', inv: { square: 140, bigSquare: 8, rect: 16, triEq: 50, triRight: 16, triIso: 20, winSquare: 6, winTri: 2, arch: 2, door: 2, slide: 2, carBase: 2, holeSquare: 6, winGrid: 2, winRect: 2, quarter: 4, spiral: 1 } },
    { label: '超大 ~400 塊', inv: { square: 230, bigSquare: 12, rect: 24, triEq: 80, triRight: 24, triIso: 30, winSquare: 6, winTri: 2, arch: 2, door: 2, slide: 2, carBase: 2, holeSquare: 6, winGrid: 2, winRect: 2, quarter: 4, spiral: 1 } },
    { label: '幾盒合埋 ~900 塊', inv: { square: 480, bigSquare: 40, rect: 40, triEq: 260, triRight: 40, triIso: 60, winSquare: 6, winTri: 2, arch: 2, door: 2, slide: 2, carBase: 2, holeSquare: 6, winGrid: 2, winRect: 2, quarter: 4, spiral: 1 } },
  ],
  pieces: (k: number) => `${k} 塊`,
  back: '返回',
  prev: '上一步',
  next: '下一步',
  finish: '完成！',
  speak: '讀出嚟',
  showAll: '睇晒成個',
  stepOf: (i: number, total: number) => `第 ${i} 步／共 ${total} 步`,
  jumpToStep: '撳一下跳去嗰一步（亦可以用 ← → 鍵）',
  totalSteps: (total: number) => `共 ${total} 步`,
  overview: '預覽',
  startBuild: '開始砌！',
  doneTitle: '好叻呀！砌好咗！🎉',
  doneBody: '同屋企人影張相留念啦！',
  partsTitle: '要用嘅磁力片',
  have: '屋企有',
  need: '要用',
  issuesTitle: '溫馨提示',
  noIssues: '檢查過，冇問題，可以砌！',
  settings: '家長設定',
  brand: '牌子',
  calibrate: '尺寸校準（用尺量一塊）',
  unitLabel: '正方形邊長 (mm)',
  isoLabel: '長三角形斜邊 (mm)',
  thickLabel: '厚度 (mm)',
  verified: '已核實',
  unverified: '未核實',
  measuredByParent: '家長量度',
  inventoryTitle: '屋企有幾多塊',
  game: {
    entry: '🎮 遊戲模式',
    entryDesc: '磁力修補、數學任務、每日挑戰，郁手砌、自動判斷，仲有星星攞！',
    title: '遊戲模式',
    stars: (n: number) => `⭐ ${n}`,
    modes: {
      puzzle: { emoji: '🧲', name: '磁力修補師', desc: '作品穿咗窿！拖備用片過去，磁石一吸、轉啱角度就補好。' },
      math: { emoji: '📐', name: '數學工程師', desc: '照任務卡砌：數邊、數面、計面積周長，砌啱自動過關。' },
      daily: { emoji: '📅', name: '今日挑戰', desc: '每日一個新嘅修補任務，跟你嘅年齡揀難度。' },
      creative: { emoji: '🎨', name: '創意', desc: '攞一張挑戰卡，用你嘅磁力片自己砌！' },
    },
    tiers: ['', '3–4 歲', '4–5 歲', '5–6 歲', '6–8 歲', '8 歲以上'],
    levelNo: (n: number) => `第 ${n} 關`,
    locked: '🔒 過咗上一關先開',
    starsOf: (n: number) => '⭐'.repeat(n) + '☆'.repeat(3 - n),
    back: '返去揀關',
    next: '下一關 ▶',
    again: '再玩一次',
    menu: '返去揀遊戲',
    gained: (n: number) => (n > 0 ? `多咗 ${n} 粒星！` : '星星同上次一樣，試吓攞更多！'),
    timer: (sec: number) => `⏱ ${sec} 秒`,
    /** Sentences read aloud (a child who cannot read yet plays by ear). */
    voice: {
      replay: '🔊 再聽一次',
      puzzleIntro: (label: string, name: string, gaps: number, turn: boolean) =>
        `${label}，${name}。呢個作品穿咗 ${gaps} 個窿。搵吓邊度唔見咗片，將托盤上面啱嘅片拖過去，片一近條邊就會吸住。` +
        (turn ? '吸住之後要轉啱角度，先會咔一聲黐實。' : ''),
      hint: '睇吓個跳緊嘅箭咀，佢指住嘅地方就係缺口。',
      win: (stars: number) => `修補完成！你攞到 ${stars} 粒星！`,
      missionIntro: (title: string, brief: string, goals: string[]) => `任務：${title}。${brief}要做到：${goals.join('；')}。`,
      goalDone: (g: string) => `做到喇：${g}！`,
      missionDone: (stars: number) => `任務完成！你攞到 ${stars} 粒星！`,
    },
    puzzle: {
      howTo: '拖托盤上面嘅片去作品嘅缺口，片一近條邊就會好似磁石咁吸住。',
      howToTurn: '吸住之後拖橙色圓點，或者撳「↺ ↻」慢慢轉；轉到差唔多啱位，磁石就會「咔」一聲吸實。',
      howToFlip: '直角三角形要留意方向，唔啱就撳「🔄 反轉」。',
      progress: (n: number, m: number) => `補好 ${n} / ${m} 個缺口`,
      mistakes: (n: number) => `放錯 ${n} 次`,
      gaps: (n: number) => `缺 ${n} 塊`,
      wrongSpot: '唔係呢度，或者角度唔啱，再試吓！',
      wrongKind: (name: string) => `位置啱咗！不過呢個窿要用「${name}」，換一塊試吓。`,
      snapped: '吸住咗！轉吓角度睇吓啱唔啱位。',
      locked: ['啱晒！咔一聲黐實咗！', '好叻！補好咗！', '正！再嚟！'],
      turnLeft: '↺ 轉',
      turnRight: '↻ 轉',
      flip: '🔄 反轉',
      toTray: '↩ 放返托盤',
      hint: '💡 提示',
      hintUsed: '睇吓跳緊嘅箭咀：佢指住嘅地方就係缺口。',
      hintHere: '缺口喺度',
      win: '修補完成！',
      rules: (par: number) => `⭐ 補好　⭐⭐ 放錯唔多過 1 次　⭐⭐⭐ 冇用提示又喺 ${par} 秒內`,
      daily: (d: string) => `今日挑戰 ${d}`,
    },
    mission: {
      list: '任務卡：每張都有幾個條件，砌嘅時候會即時幫你打剔。',
      rules: (par: number) => `⭐ 完成任務　⭐⭐ 企得穩　⭐⭐⭐ ${par} 秒內完成`,
      done: '任務完成！',
      keep: '繼續砌',
      toList: '返去任務卡',
      now: (x: string) => `（而家：${x}）`,
      others: (n: number) => `（多咗 ${n} 塊其他形狀）`,
      yes: '有',
      no: '未',
      cards: {
        tower2: { title: '兩層高塔', brief: '砌一座至少 2 格高、企得穩嘅塔。' },
        'ten-squares': { title: '十塊正方形', brief: '一個正方體用 5 塊正方形。砌幾多個先會剛好用 10 塊？' },
        colours3: { title: '三色作品', brief: '用最少 3 種顏色、最少 6 塊片。' },
        tri3sq2: { title: '3 三角 + 2 正方', brief: '剛好 3 塊三角形加 2 塊正方形，一共 5 塊。' },
        area6: { title: '面積 6 格', brief: '喺地上鋪片，令地板面積剛好係 6 格。' },
        cube12: { title: '12 條邊嘅立體', brief: '砌一個完全封口、6 個面、12 條邊嘅立體。' },
        mirror: { title: '左右對稱', brief: '左邊同右邊一模一樣，最少 8 塊，仲要企得穩。' },
        area8p12: { title: '面積 8、周長 12', brief: '地板面積 8 格，外圍一圈剛好 12 條邊咁長。' },
        pyramid: { title: '金字塔', brief: '封口嘅立體：5 個面、8 條邊、5 個角。' },
        tall4: { title: '高塔挑戰', brief: '最少 4 格高，唔可以用多過 24 塊，仲要企得穩。' },
        bridge: { title: '搭橋', brief: '有一塊平放嘅片離地最少 1 格、下面係空，好似橋面咁。' },
        prism: { title: '三角柱', brief: '封口嘅立體：5 個面、9 條邊、6 個角。（帳篷加塊地板？）' },
        area9p12: { title: '最短周長', brief: '地板面積 9 格，但周長要最短：剛好 12。' },
        euler: { title: '鑽石', brief: '只用三角形，封口：8 個面、12 條邊。點 − 邊 + 面 = ?' },
      } as Record<string, { title: string; brief: string }>,
      shape: { square: '正方形', triangle: '三角形', rect: '長方形', other: '特別片' } as Record<string, string>,
      goal: (g: Goal): string => {
        const sh = (k: string) => ({ square: '正方形', triangle: '三角形', rect: '長方形', other: '特別片' })[k] ?? k;
        switch (g.type) {
          case 'shape': return `剛好 ${g.n} 塊${sh(g.shape)}`;
          case 'only': return `只用${g.shapes.map(sh).join('、')}`;
          case 'total': return `一共剛好 ${g.n} 塊`;
          case 'totalMax': return `唔多過 ${g.n} 塊`;
          case 'totalMin': return `最少 ${g.n} 塊`;
          case 'height': return `最少 ${g.n} 格高`;
          case 'closed': return '完全封口（每條邊都有兩塊片夾住）';
          case 'edges': return `剛好 ${g.n} 條邊`;
          case 'faces': return `剛好 ${g.n} 個面`;
          case 'vertices': return `剛好 ${g.n} 個角（頂點）`;
          case 'symmetric': return '左右（或者前後）對稱';
          case 'area': return `地板面積 ${g.n} 格`;
          case 'perimeter': return `地板周長 ${g.n}`;
          case 'span': return '有一塊平放嘅片離地、下面係空';
          case 'colours': return `最少 ${g.n} 種顏色`;
          case 'stable': return '企得穩（冇紅色問題）';
        }
      },
    },
    creativeTitle: '創意挑戰卡',
    creativeHint: '揀一張卡，會打開 DIY 工作室，跟住任務砌。砌完可以儲存或者開始砌步驟。',
    another: '🎲 換三張',
    go: '開始砌！',
    challenges: [
      { id: 'animal', emoji: '🐘', title: '砌一隻動物', brief: '用最多 12 塊片砌一隻動物，要有頭、身體同四隻腳。' },
      { id: 'house', emoji: '🏠', title: '三角形同正方形屋', brief: '只用正方形同三角形砌一間有屋頂嘅屋。' },
      { id: 'tower', emoji: '🗼', title: '最高嘅塔', brief: '用唔超過 20 塊片，砌一座企得穩嘅高塔。' },
      { id: 'car', emoji: '🚗', title: '行得嘅車', brief: '用小車底座砌一部車，加車頂同車窗。' },
      { id: 'sym', emoji: '🦋', title: '左右對稱', brief: '砌一個左邊同右邊一模一樣嘅作品，似蝴蝶或者城堡。' },
      { id: 'park', emoji: '🛝', title: '遊樂場', brief: '砌一個有滑梯嘅遊樂場，等玩具公仔玩。' },
      { id: 'rainbow', emoji: '🌈', title: '彩虹屋', brief: '至少用三種唔同顏色，每層一種顏色。' },
      { id: 'box', emoji: '🎁', title: '玩具收納盒', brief: '砌一個可以放入一粒波嘅盒仔，仲要有蓋。' },
      { id: 'window', emoji: '🪟', title: '有窗嘅屋', brief: '用窗框片砌一間可以望到入面嘅屋。' },
      { id: 'robot', emoji: '🤖', title: '機械人', brief: '用正方形同三角形砌一個機械人，有頭、手同腳。' },
      { id: 'bridge', emoji: '🌉', title: '橋', brief: '砌一道橋，下面要夠高，可以俾玩具車駛過。' },
      { id: 'castle', emoji: '🏰', title: '城堡', brief: '砌一座有塔樓同城門嘅城堡。' },
    ],
  },
  scan: {
    title: '📷 影相數片',
    hint: '將所有磁力片攤平喺淺色桌面，拍一張清楚嘅相（唔好疊埋），AI 會幫你數。數完要自己核對。',
    pick: '揀相或者影相',
    counting: 'AI 睇緊相，數緊片…（大約一至兩分鐘）',
    failed: '數唔到，請確認 AI 助手已開（npm run dev），再試過。',
    result: '數到呢啲，可以改數量：',
    nothing: '相入面睇唔到磁力片。',
    replace: '用呢個做庫存',
    add: '加落現有庫存',
    discard: '唔要',
    applied: '庫存已更新。',
  },
  suggest: {
    title: '💡 用你嘅片可以砌乜',
    ready: '夠片，可以即刻砌',
    almost: '差少少就夠',
    none: '暫時冇現成作品夠片，試吓叫 AI 用你有嘅片度身設計。',
    missing: (n: number) => `仲欠 ${n} 塊`,
    ai: '🤖 叫 AI 度身設計一個',
    aiRequest: '用我而家有嘅磁力片，設計一個最有趣、而且片數夠用嘅作品。',
    aiBusy: 'AI 設計緊…',
    aiFail: 'AI 設計唔到，請確認 AI 助手已開。',
    empty: '庫存係 0，先影相數片或者填數量。',
  },
  close: '完成',
  agent: 'AI 助手',
  agentOffline: '未安裝',
  thinking: ['魔法師諗緊…', '揀緊磁力片…', '檢查緊會唔會冧…', '就快好喇…'],
  reviewing: '魔法師睇緊似唔似，再執靚啲…',
  aiFailed: '魔法失靈咗，試多次或者換個講法？',
  changeIt: '想改啲咩？例如：再高啲、加多座塔',
  changeButton: '改一改',
  diy: {
    title: 'DIY 自由砌',
    homeCard: '由空白開始，自己砌！',
    edit: '✏️ DIY 改',
    myWorks: '我的作品',
    open: '打開',
    remove: '刪除',
    confirmRemove: '確定刪除呢個作品？',
    unsaved: '仲未儲存，確定離開？',
    save: '💾 儲存',
    saved: '已儲存',
    build: '▶ 去砌',
    undo: '↶',
    redo: '↷',
    recenter: '🎯 置中',
    clear: '🧹 清空',
    confirmClear: '確定清空晒？',
    namePlaceholder: '幫作品改個名',
    tools: {
      select: '👆 揀選',
      tile: '➕ 單塊片',
      paint: '🎨 塗色',
    },
    prefabs: {
      cube: '正方體',
      bigBox: '大盒',
      house: '小屋',
      tower: '尖塔',
      tent: '帳篷',
      slab: '平台',
      stairs: '樓梯',
      hex: '六角塔',
      twist: '扭紋塔',
      tetra: '金字塔',
      octa: '鑽石',
      icosa: '足球',
      car: '小汽車',
      windowHouse: '窗屋（拱門＋鏤空窗）',
      spiralSlide: '旋轉滑梯',
    } as Record<string, string>,
    hint: {
      select: '滑鼠指住嘅部分會發亮，撳一下就揀中；㩒住直接拖去新位置（拖到其他部分上面會疊上去）。揀中單塊片後：橙色圓點拖一拖轉角度（自動吸附 0°／45°／90°）；黃色圓點係而家嘅轉軸，橙色圓點拖動就繞住轉軸轉；撳其他藍色圓點就揀嗰條邊做新轉軸；中間圓點拖去搬位，靠近另一塊片嘅邊會好似磁石咁自動黐住（黃點提示）；想喺邊上加新片，撳右邊「➕ 喺邊上黐新片」，邊上會出綠色加號。揀中塔類：綠色圓點上下拖改高矮；右邊可以變大變細、換屋頂、換顏色；方向鍵都可以移動。',
      tile: '先喺右邊揀形狀同方向，再將滑鼠移去任何一條邊（或者地上嘅格線），會見到半透明預覽，撳一下就黐上去。「自動」會順住嗰塊片嘅方向延續落去。',
      paint: '揀個顏色，滑鼠指住嘅牆身片會發亮，撳一下就塗上去：畫眼睛、鼻仔、窗、條紋都得。',
      prefab: '移動滑鼠，「{name}」嘅半透明預覽會跟住你：變紅即係放唔到，其他時候撳一下就放喺預覽嘅位置。指住已有嘅部分會揀中佢；想疊上去就㩒住 Shift 再指住佢。',
      empty: '一齊由零開始！揀左邊一樣積木，撳地上放落去。',
    },
    color: '顏色',
    roofColor: '屋頂顏色',
    move: '移動',
    left: '⬅ 左',
    right: '右 ➡',
    back: '⬆ 後',
    front: '前 ⬇',
    taller: '高啲',
    shorter: '矮啲',
    wider: '闊啲',
    narrower: '窄啲',
    longer: '長啲',
    shorter2: '短啲',
    bigger: '大啲',
    smaller: '細啲',
    moreSides: '多啲邊',
    fewerSides: '少啲邊',
    tiltUp: '翹高啲',
    tiltDown: '放低啲',
    roof: '換屋頂',
    shape: '換形狀',
    direction: '換方向',
    duplicate: '📋 複製',
    pickMore: '➕ 加選多塊',
    group: '🔗 組合',
    ungroup: '✂️ 解開組合',
    groupHint: '撳「加選多塊」（或者按住 Shift），再撳多幾個部分，之後撳「組合」，佢哋就會一齊搬、一齊複製、一齊刪除。',
    inGroup: (n: number) => `已經同其他 ${n - 1} 個部分組合咗，會一齊郁。`,
    picked: (n: number) => `已揀 ${n} 個部分`,
    chainMode: '➕ 喺邊上黐新片',
    chainHint: '開啟後，邊上嘅綠色加號撳一下或拖一拖，就黐一塊新片',
    delete: '🗑 刪除',
    nothingSelected: '未揀嘢。撳作品入面任何一部分去揀佢。',
    newTile: '加一塊片',
    tileShape: '形狀',
    tileDir: '方向',
    tileTilt: '斜度',
    addTile: '黐上去！',
    auto: '自動延續',
    viewHelp: '🖱 左鍵拖空地：轉方向 · 右鍵拖：平移 · 滾輪：拉近拉遠 · 🎯 置中：返回作品',
    specialTitle: '特殊片（撳邊條邊黐上去）',
    specialShort: { winSquare: '窗框', winTri: '三角窗', arch: '拱門', door: '門框', slide: '滑梯', holeSquare: '圓孔', winGrid: '田字窗', winRect: '長窗框', quarter: '四分圓' } as Record<string, string>,
    shapeNames: {
      square: '正方形',
      bigSquare: '大正方形（黐兩格長嘅邊）',
      rect: '長方形・企身（短邊黐住，伸出兩格）',
      rectLong: '長方形・瞓低（長邊黐兩格長嘅邊）',
      triEq: '三角形',
      triIso: '長三角形',
      triRight: '直角三角形',
      winSquare: '窗框片・正方形，中間鏤空',
      winTri: '三角窗框片・三角形，中間鏤空',
      arch: '拱門片・正方形，底邊有拱門洞',
      door: '門框片・長方形企身，底邊有門洞',
      slide: '滑梯片・長方形，兩邊有欄，可以斜放做滑梯／斜路',
      holeSquare: '圓孔片・正方形，中間圓孔（做圓窗、接滑梯管）',
      winGrid: '田字窗框片・正方形，十字窗格',
      winRect: '長窗框片・長方形企身，中間鏤空',
      quarter: '四分一圓片・直角兩邊黐住，圓弧向外',
    } as Record<string, string>,
    gravity: '⚖️ 重力檢測',
    noIssuesYet: '冇撞埋、片數夠。砌好咗記得撳「⚖️ 重力檢測」睇吓會唔會跌。',
    gravityOk: '重力檢測通過：砌出嚟唔會跌，亦唔會冧。',
    gravityFound: (n: number) => `搵到 ${n} 個位會跌或者企唔穩，已經用紅色閃住；撳下面嘅提示可以揀中嗰部分。`,
    thisOne: '呢個',
    singleTile: '呢塊片',
    cantPlace: '放唔到：',
    dirNotHere: '呢條邊唔可以{dir}',
    cancel: '取消',
    dirs: { up: '向上', down: '向下', front: '向前', back: '向後', left: '向左', right: '向右' } as Record<string, string>,
    edgeNoTile: '呢條邊唔係一格長，黐唔到片。',
    noDirection: '呢條邊斜咗，暫時唔可以喺度加片。',
    cantPaint: '呢塊唔可以塗色（淨係正方體、大盒、尖塔嘅牆身得）。',
    tileProblem: '呢個位放唔到：',
    pieces: (n: number) => `${n} 塊`,
  },
  kindNames,
  colorNames,
  stepText,
  issueText,
  stepTitle: (step: BuildStep, label: string) =>
    step.details ? '加細節' : step.newModule ? `開始砌「${label}」` : `「${label}」`,
};

export type Locale = typeof zhHK;
