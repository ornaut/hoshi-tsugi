/**
 * Replays seeded aim sequences through the production physics, without rendering frames.
 */
import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { ABILITIES, CAMPAIGN_LENGTH, constellationClearsBefore, emptyRanks, isAwakeningStage, type AbilityId } from '../src/game/kintsugiData.ts';

const TABLET_W = 390;
const TABLET_H = 660;
const CRADLE_Y = 596;
const rafQueue: FrameRequestCallback[] = [];

function stubDom(main: Canvas): void {
  Object.assign(main, {
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
    setPointerCapture: () => {},
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: TABLET_W,
      height: TABLET_H,
      right: TABLET_W,
      bottom: TABLET_H,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }),
  });
  const g = globalThis as unknown as Record<string, unknown>;
  g.devicePixelRatio = 1;
  g.requestAnimationFrame = (cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    return rafQueue.length;
  };
  g.cancelAnimationFrame = () => {};
  g.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    key: () => null,
    length: 0,
  };
  g.document = {
    createElement: (tag: string) => {
      if (tag !== 'canvas') return { style: {} };
      const c = createCanvas(64, 64) as Canvas & { style: Record<string, string> };
      c.style = {};
      (c as unknown as { addEventListener: () => void }).addEventListener = () => {};
      return c;
    },
    addEventListener: () => {},
  };
  g.window = g;
  g.Image = class {
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    src = '';
  };
  g.performance = { now: () => 0 };
}

type Engine = {
  phase: string;
  integrity: number;
  cradleX: number;
  aimAngle: number;
  fastForward: boolean;
  vessels: {x: number; y: number; hp: bigint; targetY: number; indestructible?: boolean}[];
  roundScore: { peakChain: number; peakPearls: number };
  guardian: {x: number; y: number; hp: bigint} | null;
  beginRun(stage: number, fire: boolean, inventory: {clear: number; orbs: number}, ranks: ReturnType<typeof emptyRanks>): void;
  releaseGoldenPearls(): void;
  slashesLeft: number;
  pearls: unknown[];
  triggerKintsugiConvergence(x: number, y: number): boolean;
  update(dt: number): void;
  getBasePearlCount(): number;
  replayCap?: number;
};

function campaignRanks(stage: number, withSlash: boolean) {
  const ranks = emptyRanks();
  const priority: AbilityId[] = ['gold_lightning', 'pearl_surge', 'chain_burst', 'piercing_gold', 'sky_string', 'twin_ring', 'bounce_split'];
  if (withSlash) priority.unshift('kintsugi_slash');
  for (let i = 1; i < stage; i++) {
    if (!isAwakeningStage(i)) continue;
    const id = priority.find(k => {
      const ability = ABILITIES.find(a => a.id === k)!;
      return ranks[k] < ability.maxRank && ability.minStageToAppear <= i;
    });
    if (id) ranks[id]++;
  }
  return ranks;
}

function seedTrial(stage: number, trial: number) {
  let seed = stage * 101 + trial;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function attempt(engine: Engine, stage: number, trial: number, limit?: number) {
  engine.beginRun(stage, false, {clear: constellationClearsBefore(stage), orbs: Math.ceil((stage - 1) / 3)}, campaignRanks(stage, trial % 2 === 1));
  engine.replayCap = limit;
  const pearls = engine.getBasePearlCount();
  let volleys = 0;
  for (let step = 0; step < 16000; step++) {
    if (engine.phase === 'CLEARED' || engine.phase === 'SHATTERED') break;
    if (engine.phase === 'AIMING') {
      const stars = engine.vessels.filter(v => !v.indestructible).sort((a,b) => b.targetY - a.targetY);
      const target = engine.guardian && (!stars.length || volleys % 3 === 1) ? engine.guardian : stars[0];
      if (!target) throw Error('empty board');
      const offset = trial === 0 ? 0 : (Math.random() - 0.5) * (trial % 3 + 1) * 14;
      const angle = Math.atan2(target.y - CRADLE_Y, target.x + offset - engine.cradleX);
      engine.aimAngle = Math.max(-Math.PI + 0.18, Math.min(-0.18, angle));
      engine.releaseGoldenPearls();
      engine.fastForward = true;
      volleys++;
    }
    if (engine.phase === 'FLIGHT' && engine.slashesLeft && engine.pearls.length >= Math.min(32, pearls / 2)) {
      const target = engine.guardian ?? engine.vessels.filter(v => !v.indestructible).sort((a,b) => b.y - a.y)[0];
      if (target) engine.triggerKintsugiConvergence(target.x, target.y);
    }
    engine.update(1 / 30);
  }
  return {clear: engine.phase === 'CLEARED', pearls, volleys, lives: engine.integrity, ratio: (engine.roundScore.peakChain / engine.roundScore.peakPearls).toFixed(2)};
}

async function main() {
  const canvas = createCanvas(TABLET_W, TABLET_H);
  stubDom(canvas);
  const { KintsugiCanvasEngine } = await import('../src/game/kintsugiCanvas.ts');
  const args = process.argv.slice(2).map(Number);
  const [first = 1, last = CAMPAIGN_LENGTH, limit, trials = 24] = args;
  if (!(first >= 1 && last >= first && last <= CAMPAIGN_LENGTH)) throw Error('invalid stage range');
  let failed = 0;
  for (let stage = first; stage <= last; stage++) {
    for (let trial = 0; trial < trials; trial++) {
      seedTrial(stage, trial);
      const engine = new KintsugiCanvasEngine(canvas as unknown as HTMLCanvasElement, {
        onStateChange() {}, onAwakeningReady() {}, onVesselBroken() {}, onPrologueDismissed() {},
        onStageCleared() {}, onRunPersist() {}, onAtlasComplete() {},
      }) as unknown as Engine;
      rafQueue.length = 0;
      const result = attempt(engine, stage, trial, limit || undefined);
      if (result.clear || trial + 1 === trials) {
        console.log(stage, result.clear ? 'clear' : 'FAIL', 'pearls', result.pearls, 'volleys', result.volleys, 'lives', result.lives, 'trial', trial, 'peak ratio', result.ratio);
        if (!result.clear) failed++;
        break;
      }
    }
  }
  if (failed) process.exitCode = 1;
}

main().catch(err => { console.error(err); process.exitCode = 1; });
