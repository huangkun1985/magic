import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_INVENTORY, getProfile, planDesign, type BrandProfile, type Design, type Inventory, type Level, type Plan } from './core';

export type AgentId = 'claude' | 'codex';

/** Sizes the parent measured with a ruler; they override the brand profile. */
export interface Calibration {
  unitMm?: number;
  isoLegMm?: number;
  thicknessMm?: number;
}

interface Settings {
  brandId: string;
  calibration: Record<string, Calibration>;
  inventory: Inventory;
  agent: AgentId;
  autoSpeak: boolean;
  /** Difficulty the AI aims for, matched to the child's age. */
  level: Level;
  /** Age group shown in the gallery (0 = all). Remembered so going back keeps the choice. */
  galleryLevel: Level | 0;
  /** Builds the family made or changed in DIY mode. */
  myDesigns: SavedDesign[];
  /** Stars won in the games. */
  stars: number;
  /** Best stars per game level ('puzzle:3', 'mission:cube12', 'daily:20261127'). */
  progress: Record<string, number>;
}

export interface SavedDesign {
  id: string;
  design: Design;
  savedAt: number;
}

/** DIY editor: the design being edited plus undo / redo history. */
export interface EditorState {
  design: Design;
  past: Design[];
  future: Design[];
  /** Saved-design id this edit belongs to, once saved. */
  savedId: string | null;
  /** True when there are changes since the last save. */
  dirty: boolean;
  /** A maths mission played in the studio, and when it started (ms). */
  mission?: string | null;
  missionStart?: number;
}

const HISTORY = 60;

interface AppState extends Settings {
  view: 'home' | 'build' | 'diy' | 'game';
  /** Which game screen to open on (coming back from a mission in the studio). */
  gameEntry: 'menu' | 'missions' | 'creative';
  /** Where 返回 from a build goes. */
  returnTo: 'home' | 'diy';
  editor: EditorState | null;
  mode: 'preview' | 'build' | 'done';
  plan: Plan | null;
  step: number;
  aiReply: string | null;
  settingsOpen: boolean;
  /** Where the home page was scrolled to before opening a build. */
  homeScroll: number;
  setSettings: (s: Partial<Settings>) => void;
  setCalibration: (brandId: string, c: Calibration) => void;
  openDesign: (design: Design, aiReply?: string | null) => void;
  replan: () => void;
  goHome: () => void;
  startBuild: () => void;
  setStep: (i: number) => void;
  setMode: (m: AppState['mode']) => void;
  setSettingsOpen: (o: boolean) => void;
  goBack: () => void;
  openEditor: (design?: Design, savedId?: string | null, mission?: string | null) => void;
  openGame: () => void;
  addStars: (n: number) => void;
  /** Keep the best result for a level; the total only grows by the improvement. Returns the gain. */
  recordStars: (key: string, stars: number) => number;
  /** Replace the edited design; pushes the old one on the undo stack. */
  edit: (design: Design) => void;
  undo: () => void;
  redo: () => void;
  saveEditor: () => void;
  closeEditor: () => void;
  buildFromEditor: () => void;
  deleteMyDesign: (id: string) => void;
}

const BLANK: Design = { name: '我的作品', modules: [] };

export function effectiveProfile(brandId: string, cal?: Calibration): BrandProfile {
  const p = getProfile(brandId);
  const by = '家長量度';
  return {
    ...p,
    unit: cal?.unitMm ? { mm: cal.unitMm, source: by } : p.unit,
    isoLeg: cal?.isoLegMm ? { mm: cal.isoLegMm, source: by } : p.isoLeg,
    thickness: cal?.thicknessMm ? { mm: cal.thicknessMm, source: by } : p.thickness,
  };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      brandId: 'magna-tiles',
      calibration: {},
      inventory: DEFAULT_INVENTORY,
      agent: 'claude',
      autoSpeak: true,
      level: 3,
      galleryLevel: 0,
      myDesigns: [],
      stars: 0,
      progress: {},
      homeScroll: 0,
      view: 'home',
      gameEntry: 'menu',
      returnTo: 'home',
      editor: null,
      mode: 'preview',
      plan: null,
      step: 0,
      aiReply: null,
      settingsOpen: false,
      setSettings: (s) => {
        set(s);
        get().replan();
      },
      setCalibration: (brandId, c) => {
        set({ calibration: { ...get().calibration, [brandId]: c } });
        get().replan();
      },
      openDesign: (design, aiReply = null) => {
        const s = get();
        const plan = planDesign(design, effectiveProfile(s.brandId, s.calibration[s.brandId]), s.inventory);
        const homeScroll = s.view === 'home' ? window.scrollY : s.homeScroll;
        set({ plan, view: 'build', mode: 'preview', step: 0, aiReply, homeScroll, returnTo: s.view === 'diy' ? 'diy' : s.view === 'build' ? s.returnTo : 'home' });
      },
      replan: () => {
        const s = get();
        if (!s.plan) return;
        const plan = planDesign(s.plan.design, effectiveProfile(s.brandId, s.calibration[s.brandId]), s.inventory);
        set({ plan, step: Math.min(s.step, Math.max(plan.steps.length - 1, 0)) });
      },
      goHome: () => set({ view: 'home', plan: null, aiReply: null }),
      startBuild: () => set({ mode: 'build', step: 0 }),
      setStep: (i) => set({ step: i }),
      setMode: (mode) => set({ mode }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      goBack: () => {
        const s = get();
        if (s.returnTo === 'diy' && s.editor) set({ view: 'diy', plan: null, aiReply: null });
        else s.goHome();
      },
      openEditor: (design, savedId = null, mission = null) => {
        const s = get();
        const homeScroll = s.view === 'home' ? window.scrollY : s.homeScroll;
        // Edit a copy: gallery designs stay as they are.
        const copy: Design = design ? JSON.parse(JSON.stringify(design)) : JSON.parse(JSON.stringify(BLANK));
        set({ view: 'diy', homeScroll, editor: { design: copy, past: [], future: [], savedId, dirty: false, mission, missionStart: Date.now() } });
      },
      openGame: () => {
        const s = get();
        set({ view: 'game', gameEntry: 'menu', homeScroll: s.view === 'home' ? window.scrollY : s.homeScroll });
      },
      addStars: (n) => set({ stars: get().stars + n }),
      recordStars: (key, stars) => {
        const s = get();
        const before = s.progress[key] ?? 0;
        const gain = Math.max(0, stars - before);
        if (gain) set({ stars: s.stars + gain, progress: { ...s.progress, [key]: stars } });
        return gain;
      },
      edit: (design) => {
        const e = get().editor;
        if (!e) return;
        set({ editor: { ...e, design, past: [...e.past, e.design].slice(-HISTORY), future: [], dirty: true } });
      },
      undo: () => {
        const e = get().editor;
        if (!e || !e.past.length) return;
        set({ editor: { ...e, design: e.past[e.past.length - 1], past: e.past.slice(0, -1), future: [e.design, ...e.future], dirty: true } });
      },
      redo: () => {
        const e = get().editor;
        if (!e || !e.future.length) return;
        set({ editor: { ...e, design: e.future[0], past: [...e.past, e.design], future: e.future.slice(1), dirty: true } });
      },
      saveEditor: () => {
        const s = get();
        const e = s.editor;
        if (!e) return;
        const id = e.savedId ?? `my-${Date.now()}`;
        const entry: SavedDesign = { id, design: e.design, savedAt: Date.now() };
        const others = s.myDesigns.filter((d) => d.id !== id);
        set({ myDesigns: [entry, ...others], editor: { ...e, savedId: id, dirty: false } });
      },
      // A mission or challenge card goes back to the game it came from.
      closeEditor: () => {
        const e = get().editor;
        if (e?.mission) set({ view: 'game', gameEntry: e.mission === 'creative' ? 'creative' : 'missions', editor: null, returnTo: 'home' });
        else set({ view: 'home', editor: null, returnTo: 'home' });
      },
      buildFromEditor: () => {
        const e = get().editor;
        if (e) get().openDesign(e.design);
      },
      deleteMyDesign: (id) => set({ myDesigns: get().myDesigns.filter((d) => d.id !== id) }),
    }),
    {
      name: 'magtile-settings',
      // Older saves lack the special pieces: fill them from the defaults.
      merge: (saved, current) => {
        const m = { ...current, ...(saved as object) } as typeof current;
        m.inventory = { ...DEFAULT_INVENTORY, ...m.inventory };
        return m;
      },
      partialize: (s) => ({ brandId: s.brandId, calibration: s.calibration, inventory: s.inventory, agent: s.agent, autoSpeak: s.autoSpeak, level: s.level, galleryLevel: s.galleryLevel, myDesigns: s.myDesigns, stars: s.stars, progress: s.progress }),
    },
  ),
);
