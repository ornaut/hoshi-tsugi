import { SharedRanks } from '../game/sharedRanks';
import { sound } from '../audio/kintsugiAudio';
import { KintsugiCanvasEngine, KintsugiHudState } from '../game/kintsugiCanvas';
import {
  ABILITIES,
  AbilityDef,
  KintsugiRecord,
  RunSnapshot,
  StageClearInfo,
  clearRun,
  constellationForStage,
  getStageBlueprint,
  formatCombatValue,
  CAMPAIGN_LENGTH,
  isBossStage,
  isCampaignFinale,
  isGrandBossStage,
  isMidBossStage,
  isNightUnlocked,
  loadRecord,
  loadRun,
  nightSelectCount,
  noteClear,
  rankClears,
  replayPearlCap,
  ownedPearls,
  emptyRanks,
  stagePearlDamage,
  RankedClear,
  saveRecord,
  saveRun,
  SEASON_PLATE,
} from '../game/kintsugiData';
import { atlasFigure, magnitudeMilestones, magnitudeOf } from '../game/constellations';
import { stageCaption } from '../game/visualTheme';
import { rewardAdsConfigured, showRewarded, privacyOptionsRequired, showAdPrivacyOptions } from '../native/ads';

function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const RANK_MARKS = ['', '1', '2', '3', '4', '5'];

type MenuView = 'home' | 'nights' | 'records' | 'privacy';

export class KintsugiApp {
  private root: HTMLElement;
  private frame!: HTMLElement;
  private engine!: KintsugiCanvasEngine;
  private record: KintsugiRecord;
  private run: RunSnapshot | null;
  private shared: SharedRanks;
  private choices: AbilityDef[] = [];
  private lastClearedStage = 1;
  private menu: MenuView = 'home';
  private playing = false;
  private savedOnReturn = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.record = loadRecord();
    this.shared = new SharedRanks(this.record);
    this.run = loadRun();
    sound.enabled = this.record.soundOn;

    this.mountShell();
    this.mountEngine();
    this.applyTheme();
    this.renderMenu('home');
    this.bindLifecycle();
    if (new URLSearchParams(location.search).has('epilogue')) {
      requestAnimationFrame(() => this.renderAtlasComplete());
    }

    (window as unknown as Record<string, unknown>).__KINTSUGI__ = {
      app: this,
      engine: this.engine,
      getRecord: () => this.record,
      showAtlasComplete: () => this.renderAtlasComplete(),
    };

    window.addEventListener('resize', () => this.fitStage());
  }

  private bindLifecycle(): void {
    const hide = () => {
      this.engine.setPaused(true);
      sound.duck();
    };
    const show = () => {
      this.engine.setPaused(false);
      if (this.record.soundOn) sound.unduck();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hide();
      else show();
    });
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    void this.bindNativeLifecycle(hide, show);
  }

  private async bindNativeLifecycle(hide: () => void, show: () => void): Promise<void> {
    try {
      const mod = await import('@capacitor/app');
      await mod.App.addListener('pause', hide);
      await mod.App.addListener('resume', show);
    } catch {
      /* web 単体では Capacitor が無い */
    }
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <div class="lacquer-frame" id="lacquer-frame">
        <header class="top-margin prologue-dim" id="top-margin">
          <div class="act-inscription">
            <span class="act-kanji" id="hud-act-kanji" data-testid="hud-act">星継</span>
            <span class="act-sub" id="hud-act-sub">星図</span>
            <span class="awakening-dots" id="hud-awake-dots" title="次の星座まで"></span>
          </div>

          <div class="utility-glyphs">
            <button class="glyph-btn" id="btn-sound" title="音の入切">${this.record.soundOn ? '音' : '静'}</button>
            <button class="glyph-btn" id="btn-prologue" data-testid="btn-prologue" title="図へ戻る">図</button>
          </div>
        </header>

        <div class="ability-crest-strip" id="ability-crest-strip" data-testid="ability-crests"></div>

        <div class="guardian-strip" id="guardian-strip">
          <div class="guardian-strip-row">
            <span id="guardian-name">オリオン</span>
            <span id="guardian-sub" style="color:var(--cinnabar);font-size:11px;"></span>
          </div>
          <div class="guardian-hairline">
            <div class="guardian-hairline-fill" id="guardian-fill" style="width:100%;"></div>
          </div>
        </div>

        <main class="tablet-stage" id="tablet-stage">
          <canvas id="kintsugi-canvas" data-map-paper="true" data-testid="kintsugi-canvas"></canvas>
          <div id="prologue-host"></div>
        </main>

        <footer class="bottom-margin">
          <div class="slash-seal" id="hud-slash-seal" data-testid="hud-slash">
            <span class="slash-pips" id="hud-slash-pips"></span>
            <span id="hud-guidance"></span>
          </div>
          <div class="bottom-right-group">
            <span class="resonance-note" id="hud-chain"></span>
            <button class="ff-btn" id="btn-ff" data-testid="btn-ff" type="button" title="時を急ぐ">
              <span class="ff-chevrons" aria-hidden="true"><i></i><i></i></span>
              <span class="ff-cap">流</span>
            </button>
          </div>
        </footer>

        <div id="ceremony-host"></div>
      </div>
    `;

    this.frame = this.root.querySelector('#lacquer-frame') as HTMLElement;

    this.frame.querySelector('#btn-sound')?.addEventListener('click', () => {
      this.record.soundOn = !this.record.soundOn;
      sound.enabled = this.record.soundOn;
      if (this.record.soundOn) sound.playPorcelainChime(4, false);
      saveRecord(this.record);
      const btn = this.frame.querySelector('#btn-sound');
      if (btn) btn.textContent = this.record.soundOn ? '音' : '静';
    });

    this.frame.querySelector('#btn-prologue')?.addEventListener('click', () => {
      sound.unlock();
      sound.playThreadTick(2);
      this.goHome(true);
    });

    this.frame.querySelector('#btn-ff')?.addEventListener('click', () => {
      this.engine.toggleFastForward();
    });
  }

  private mountEngine(): void {
    const canvas = this.frame.querySelector('#kintsugi-canvas') as HTMLCanvasElement;
    this.engine = new KintsugiCanvasEngine(canvas, {
      replayCap: (stage, owned) => {
        if (stage <= this.record.highestCleared) return replayPearlCap(stage, this.record.firstPearls[stage]);
        this.record.firstPearls[stage] ??= owned;
        return undefined;
      },
      alreadyRewarded: stage => !!this.record.rewarded[stage],
      claimedOrbs: stage => this.record.orbClaims[stage] ?? 0,
      onOrbClaim: (stage, slot) => { this.record.orbClaims[stage] = (this.record.orbClaims[stage] ?? 0) | slot; },
      onStateChange: (hud) => this.syncHud(hud),
      onPrologueDismissed: () => {
        this.playing = true;
        this.renderMenuHost('');
        this.fitStage();
      },
      onStageCleared: (info) => this.handleStageCleared(info),
      onRunPersist: (snap) => {
        this.run = snap;
        saveRun(snap);
        this.shared.note(snap.stage, snap.roundScore);
        this.record.ranks = { ...snap.ranks };
        this.record.peakClearPearls = Math.max(this.record.peakClearPearls, snap.stageClearBonusPearls);
        this.record.peakOrbPearls = Math.max(this.record.peakOrbPearls, snap.collectedOrbPearls);
        saveRecord(this.record);
      },
      onAwakeningReady: (stageCleared, maxChain) => {
        this.lastClearedStage = stageCleared;
        this.noteProgress(stageCleared + 1, maxChain);
        this.rollThreeAbilities(stageCleared);
        if (this.choices.length) this.renderAwakeningModal(stageCleared);
        else this.engine.proceedAfterAwakening();
      },
      onVesselBroken: (stageReached, longestChain) => {
        this.shared.note(stageReached, this.engine.exportRun().roundScore);
        this.noteProgress(stageReached, longestChain);
        const snap = this.engine.exportRun();
        this.run = { ...snap, integrity: snap.maxIntegrity, revivesUsed: 0, roundScore: undefined };
        saveRun(this.run);
        this.playing = false;
        this.renderBrokenModal(stageReached, snap.roundScore?.maxCombo ?? 0);

      },
      onAtlasComplete: (info) => this.handleAtlasComplete(info),
    });

    this.fitStage();
  }

  private applyTheme(): void {
    this.record.theme = 'atlas';
    saveRecord(this.record);
    this.frame.dataset.theme = 'atlas';
    this.engine.setTheme('atlas');
  }

  private cap(stage: number): string {
    return stageCaption(stage);
  }

  private starPoly(x: number, y: number, r: number): string {
    const pts: string[] = [];
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.38;
      pts.push(`${(x + Math.cos(a) * rad).toFixed(1)},${(y + Math.sin(a) * rad).toFixed(1)}`);
    }
    return pts.join(' ');
  }

  private figureSvg(stage: number, w: number, h: number, cls = 'night-glyph', animate = false): string {
    const fig = atlasFigure(stage);
    const pad = 10;
    const iw = w - pad * 2;
    const ih = h - pad * 2;
    const x = (s: { x: number; y: number }) => pad + s.x * iw;
    const y = (s: { x: number; y: number }) => pad + s.y * ih;
    const lines = fig.edges
      .map(([a, b], i) => {
        const p = fig.stars[a];
        const q = fig.stars[b];
        if (!p || !q) return '';
        const anim = animate
          ? `stroke-dasharray="160" stroke-dashoffset="160" style="animation:stitch-draw 0.9s ease ${0.12 + i * 0.08}s forwards"`
          : '';
        return `<line x1="${x(p).toFixed(1)}" y1="${y(p).toFixed(1)}" x2="${x(q).toFixed(1)}" y2="${y(q).toFixed(1)}" stroke="#8a6a2e" stroke-width="1.45" stroke-linecap="round" fill="none" ${anim}/>`;
      })
      .join('');
    const dots = fig.stars
      .map((s, i) => {
        const pop = animate ? `style="animation:star-pop 0.35s ease ${0.35 + i * 0.05}s both"` : '';
        return `<polygon points="${this.starPoly(x(s), y(s), cls === 'night-glyph' ? 3.4 : 4.6)}" fill="#2c2416" ${pop}/>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="#f4eee0" stroke="#8a6a2e" stroke-width="0.7"/>${lines}${dots}</svg>`;
  }

  private goHome(saveIfPlaying: boolean): void {
    this.clearCeremonyModal();
    if (saveIfPlaying && this.playing && this.engine.phase !== 'SHATTERED' && this.engine.phase !== 'PROLOGUE') {
      const snap = this.engine.exportRun();
      this.run = snap;
      saveRun(snap);
      this.savedOnReturn = true;
    }
    this.playing = false;
    this.engine.preparePrologue();
    this.renderMenu('home');
  }

  private startNewNight(startStage: number, carriedRanks?: RunSnapshot['ranks'], replayPearls?: number): void {
    sound.unlock();
    sound.playKintsugiConvergence();
    this.engine.showFirstAimHint = this.record.runsPlayed === 0 && startStage === 1;
    this.savedOnReturn = false;
    if (!carriedRanks) {
      this.record.peakClearPearls = 0;
      this.record.peakOrbPearls = 0;
      this.record.orbClaims = {};
      this.record.rewarded = {};
      this.record.firstPearls = {};
      this.record.ranks = emptyRanks();
    }
    this.record.runsPlayed += 1;
    saveRecord(this.record);
    this.playing = true;
    this.engine.beginRun(startStage, false, {
      clear: this.record.peakClearPearls,
      orbs: this.record.peakOrbPearls,
    }, carriedRanks, replayPearls);
  }

  private requestNewNight(stage: number, carriedRanks?: RunSnapshot['ranks']): void {
    const replay = !!carriedRanks && stage <= this.record.highestCleared;
    const cap = replayPearlCap(stage, this.record.firstPearls[stage]);
    const available = Math.min(cap, ownedPearls(this.record.peakClearPearls, this.record.peakOrbPearls, carriedRanks?.pearl_surge ?? 0, stage));
    if (!this.run && !replay) {
      this.startNewNight(stage, carriedRanks);
      return;
    }
    const from = this.menu;
    this.renderMenuHost(`
      <div class="prologue-veil">
        <div class="home-main">
          <div class="menu-title">「${getStageBlueprint(stage).title}」を始めますか？</div>
          <p>${this.run ? '保存中の「' + getStageBlueprint(this.run.stage).title + '」の途中経過を置き換えます。' : ''}${carriedRanks ? '獲得した能力を引き継ぎます。' : '弾は6個、すべての能力はランク0から始まります。'}</p>
          ${replay ? `<div class="replay-settings">
            <label for="replay-pearls">一投の弾数 <output id="pearl-count">${available}</output> 個</label>
            <input id="replay-pearls" type="range" min="1" max="${available}" value="${available}">
            <small>この図の上限 ${cap}個 · 基礎ダメージ ${formatCombatValue(stagePearlDamage(stage))}</small>
            <small>${this.record.rewarded[stage] ? 'この周回の報酬は獲得済みです。' : 'この周回の初クリア報酬を獲得できます。'}</small>
          </div>` : ''}

        </div>
        <div class="home-actions">
          <button class="prologue-trigger-btn" id="keep-run">戻る</button>
          <button class="home-link" id="replace-run">${replay ? 'この弾数で再挑戦' : 'はじめる'}</button>
        </div>
      </div>
    `);
    this.frame.querySelector('#keep-run')?.addEventListener('click', () => this.renderMenu(from));
    const slider = this.frame.querySelector<HTMLInputElement>('#replay-pearls');
    slider?.addEventListener('input', () => { this.frame.querySelector('output')!.value = slider.value; });
    this.frame.querySelector('#replace-run')?.addEventListener('click', () => this.startNewNight(stage, carriedRanks, slider?.valueAsNumber));
  }

  private continueRun(): void {
    const snap = this.run ?? loadRun();
    if (!snap) {
      this.startNewNight(1);
      return;
    }
    sound.unlock();
    sound.playKintsugiConvergence();
    this.playing = true;
    this.savedOnReturn = false;
    this.engine.restoreRun(snap);
  }

  private noteProgress(stageReached: number, chain: number): void {
    if (stageReached > this.record.highestStage) this.record.highestStage = stageReached;
    if (chain > this.record.longestResonance) this.record.longestResonance = chain;
    saveRecord(this.record);
  }

  private handleStageCleared(info: StageClearInfo): void {
    this.shared.note(info.stage, info);
    this.record.rewarded[info.stage] = true;
    if (isCampaignFinale(info.stage)) this.record.atlasComplete = true;
    const result = noteClear(this.record, info);
    saveRecord(this.record);
    if (isCampaignFinale(info.stage)) sound.playAtlasReturn();
    if (result.newNight || result.newChain || result.newFigure) sound.playRecordBreak();
    this.renderClearToast(info, result);
  }

  private handleAtlasComplete(info: {
    stage: number;
    longestChain: number;
    pearlCount: number;
    title: string;
  }): void {
    this.record.atlasComplete = true;
    if (info.stage > this.record.highestCleared) this.record.highestCleared = info.stage;
    if (info.longestChain > this.record.longestResonance) {
      this.record.longestResonance = info.longestChain;
    }
    saveRecord(this.record);
    this.run = null;
    clearRun();
    this.playing = false;
    this.renderAtlasComplete();
  }

  private atlasSkySvg(): string {
    const stars = [
      [124, 28],
      [188, 48],
      [62, 72],
      [156, 92],
      [98, 118],
      [210, 110],
      [44, 142],
      [168, 158],
    ];
    const edges: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 4],
      [3, 5],
      [4, 6],
      [5, 7],
      [4, 7],
    ];
    const lines = edges
      .map(
        ([a, b], i) =>
          `<line x1="${stars[a][0]}" y1="${stars[a][1]}" x2="${stars[b][0]}" y2="${stars[b][1]}" style="animation-delay:${0.12 + i * 0.08}s"/>`
      )
      .join('');
    const dots = stars
      .map(
        ([x, y], i) =>
          `<circle class="atlas-star" cx="${x}" cy="${y}" r="${i === 3 ? 3.4 : 2.2}" style="animation-delay:${0.28 + i * 0.06}s"/>`
      )
      .join('');
    return `<svg class="atlas-sky" viewBox="0 0 248 186" width="248" height="186" aria-hidden="true">${lines}${dots}</svg>`;
  }

  private renderAtlasComplete(): void {
    sound.unlock();
    sound.playAtlasReturn();
    const host = this.frame.querySelector('#ceremony-host') as HTMLElement;
    const nights = Math.max(1, this.record.runsPlayed);
    host.innerHTML = `
      <div class="ceremony-modal atlas-return" data-testid="atlas-complete">
        <div class="epilogue-box atlas-return-box">
          <div class="epilogue-stamp gold">全天還</div>
          <div class="atlas-return-kicker">OCTOGINTA OCTO</div>
          <div class="ceremony-title">図が還った</div>
          <p class="atlas-return-blurb">落ちた星は、みな金で継がれた。<br>八十八の座が、夜に戻った。</p>
          ${this.atlasSkySvg()}
          <div class="epilogue-metrics atlas-return-metrics">
            <div>縫った図<strong>${this.record.totalClears}</strong></div>
            <div>最大コンボ<strong>${this.record.longestResonance}</strong></div>
            <div>開いた夜<strong>${nights}</strong></div>
          </div>
          <p class="atlas-return-note">図譜に、すべての座が残る。</p>
          <button class="prologue-trigger-btn" id="btn-atlas-nights" data-testid="btn-atlas-nights">図譜をひらく</button>
          <button class="home-link dim" id="btn-atlas-again">もう一度、縫う</button>
          <button class="home-link dim" id="btn-atlas-home">図へ戻る</button>
        </div>
      </div>
    `;

    host.querySelector('#btn-atlas-nights')?.addEventListener('click', () => {
      this.clearCeremonyModal();
      this.playing = false;
      this.engine.preparePrologue();
      this.renderMenu('nights');
    });
    host.querySelector('#btn-atlas-again')?.addEventListener('click', () => {
      sound.playKintsugiConvergence();
      this.clearCeremonyModal();
      this.startNewNight(1);
    });
    host.querySelector('#btn-atlas-home')?.addEventListener('click', () => {
      this.clearCeremonyModal();
      this.goHome(false);
    });
  }

  private fitStage(): void {
    if (!this.engine) return;
    const stage = this.frame.querySelector('#tablet-stage') as HTMLElement;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    this.engine.resizeToStage(rect.width, rect.height);
    const canvas = stage.querySelector('canvas')!;
    stage.style.setProperty('--board-width', canvas.style.width);
    stage.style.setProperty('--board-height', canvas.style.height);
  }

  private syncHud(hud: KintsugiHudState): void {
    const topMargin = this.frame.querySelector('#top-margin');
    const atShop = hud.phase === 'PROLOGUE' || !this.playing;
    topMargin?.classList.toggle('prologue-dim', atShop);
    const pause = this.frame.querySelector<HTMLButtonElement>('#btn-prologue');
    if (pause) {
      pause.hidden = atShop;
      pause.textContent = '中断';
      pause.title = 'この図を保存して中断';
    }

    const actKanji = this.frame.querySelector('#hud-act-kanji');
    const actSub = this.frame.querySelector('#hud-act-sub');
    const awakeDots = this.frame.querySelector('#hud-awake-dots') as HTMLElement | null;
    if (actKanji) actKanji.textContent = atShop ? '星継' : hud.stageTitle;
    if (actSub) actSub.textContent = atShop ? '星図' : hud.stageLabel;

    if (awakeDots) {
      if (atShop || hud.guardianTitle) {
        awakeDots.style.display = 'none';
      } else {
        awakeDots.style.display = 'inline-flex';
        let dHtml = '';
        for (let i = 0; i < hud.sealsNeeded; i++) {
          dHtml += `<span class="awake-dot ${i < hud.awakeningSeals ? 'filled' : ''}"></span>`;
        }
        awakeDots.innerHTML = dHtml;
      }
    }

    const crestStrip = this.frame.querySelector('#ability-crest-strip') as HTMLElement | null;
    if (crestStrip) {
      const wasVisible = crestStrip.style.display === 'flex';
      if (hud.acquiredBadges.length > 0 && !atShop) {
        crestStrip.style.display = 'flex';
        crestStrip.innerHTML = hud.acquiredBadges
          .map(
            (b) =>
              `<span class="crest-chip">${b.shortCrest}<em>${RANK_MARKS[b.rank] ?? b.rank}</em></span>`
          )
          .join('');
      } else {
        crestStrip.style.display = 'none';
      }
      if ((crestStrip.style.display === 'flex') !== wasVisible) {
        requestAnimationFrame(() => this.fitStage());
      }
    }

    const gStrip = this.frame.querySelector('#guardian-strip') as HTMLElement | null;
    const gName = this.frame.querySelector('#guardian-name');
    const gSub = this.frame.querySelector('#guardian-sub') as HTMLElement | null;
    const gFill = this.frame.querySelector('#guardian-fill') as HTMLElement | null;
    if (gStrip && gName && gFill) {
      const wasVisible = gStrip.style.display === 'block';
      if (hud.guardianTitle && !atShop) {
        gStrip.style.display = 'block';
        gName.textContent = hud.guardianTitle;
        if (gSub) {
          const turns = hud.guardianTurnsLeft;
          if (turns !== null) {
            gSub.textContent = `${hud.guardianSubtitle} · あと${turns}手`;
            gSub.style.color = turns <= 2 ? '#ff8a7a' : 'var(--lamp)';
          } else if (hud.guardianSubtitle) {
            gSub.textContent = hud.guardianSubtitle;
          }
        }
        gFill.style.width = `${Math.round(hud.guardianRatio * 100)}%`;
      } else {
        gStrip.style.display = 'none';
      }
      if ((gStrip.style.display === 'block') !== wasVisible) {
        requestAnimationFrame(() => this.fitStage());
      }
    }

    const seal = this.frame.querySelector('#hud-slash-seal');
    const pipsEl = this.frame.querySelector('#hud-slash-pips');
    const guideEl = this.frame.querySelector('#hud-guidance');
    const chainEl = this.frame.querySelector('#hud-chain');
    const ffBtn = this.frame.querySelector('#btn-ff') as HTMLElement | null;

    if (pipsEl) {
      if (!hud.hasSlashAbility || atShop) {
        pipsEl.innerHTML = '';
      } else {
        const total = Math.max(hud.maxSlashes, hud.slashesLeft);
        let pHtml = '';
        for (let i = 0; i < total; i++) {
          pHtml += `<span class="slash-pip ${i >= hud.slashesLeft ? 'empty' : ''}"></span>`;
        }
        pipsEl.innerHTML = pHtml;
      }
    }

    if (seal && guideEl) {
      if (atShop) {
        seal.classList.remove('ready');
        guideEl.textContent = '';
      } else if (hud.phase === 'CLEARED') {
        seal.classList.remove('ready');
        guideEl.textContent = '縫った';
      } else if (hud.phase === 'AIMING' || hud.phase === 'TRANSITION') {
        seal.classList.remove('ready');
        guideEl.textContent = hud.stage === 1 ? '数字の星を狙う・蝕は壊れない' : '星へ線を引き、放つ';
      } else if (hud.phase === 'FLIGHT') {
        if (!hud.hasSlashAbility) {
          seal.classList.remove('ready');
          guideEl.textContent = '星を縫う';
        } else if (hud.slashesLeft > 0) {
          seal.classList.add('ready');
          guideEl.textContent = '図を叩いて金線';
        } else {
          seal.classList.remove('ready');
          guideEl.textContent = '金線は使い切った';
        }
      }
    }

    if (ffBtn) {
      ffBtn.style.display = hud.phase === 'FLIGHT' ? 'inline-flex' : 'none';
      ffBtn.classList.toggle('active', hud.fastForward);
      const cap = ffBtn.querySelector('.ff-cap');
      if (cap) cap.textContent = hud.fastForward ? '迅' : '流';
    }

    if (chainEl) {
      if (hud.phase === 'FLIGHT') {
        const next = magnitudeMilestones(hud.basePearlCount).find(n => n > hud.chainCount);
        chainEl.textContent = next
          ? `${magnitudeOf(next, hud.basePearlCount).jp}まであと${next - hud.chainCount}`
          : '';
      } else if (hud.phase === 'AIMING' || hud.phase === 'TRANSITION') {
        chainEl.textContent =
          hud.pearlDamage > 1 ? `×${hud.basePearlCount}　${formatCombatValue(hud.pearlDamage)}` : `×${hud.basePearlCount}`;
      } else {
        chainEl.textContent = '';
      }
    }

    if (hud.phase !== 'CLEARED' && hud.phase !== 'INTERLUDE' && hud.phase !== 'SHATTERED') {
      this.clearCeremonyModal();
    }
  }

  private renderMenuHost(html: string): void {
    const host = this.frame.querySelector('#prologue-host') as HTMLElement;
    this.frame.classList.toggle('map-menu', Boolean(html));
    if (host) host.innerHTML = html;
  }

  private renderMenu(view: MenuView): void {
    this.menu = view;
    this.run = loadRun();
    if (view === 'nights') this.renderNightSelect();
    else if (view === 'records') this.renderRecords();
    else if (view === 'privacy') this.renderPrivacy();
    else this.renderHome();
    requestAnimationFrame(() => this.fitStage());
  }

  private renderHome(): void {
    const recLine =
      this.record.highestCleared > 0
        ? `${this.cap(this.record.highestCleared)}まで  ·  最長 ${this.record.longestResonance}`
        : 'まだ図がない';
    const last = this.record.highestCleared > 0 ? getStageBlueprint(this.record.highestCleared) : null;
    const cont = this.run
      ? `<button class="prologue-trigger-btn" id="btn-continue" data-testid="btn-continue">つづきから　${getStageBlueprint(this.run.stage).title}</button>`
      : '';

    const returned = this.record.atlasComplete;
    this.renderMenuHost(`
      <div class="prologue-veil" data-testid="prologue-veil">
        <div class="home-main">
          ${returned ? '<div class="epilogue-stamp gold home-atlas-seal">全天還</div>' : ''}
          <button class="map-sound" id="home-sound" aria-label="音の切り替え">音 ${this.record.soundOn ? '入' : '切'}</button>
          <div class="atlas-title">星継</div>
          <div class="atlas-rule"></div>
          <div class="atlas-blurb">${returned ? '八十八の図は、還った。' : '落ちた星を金で縫い、<br>図に還す。'}</div>
          <div class="atlas-record">${recLine}${last ? `　${last.title}` : ''}</div>
        </div>
        <div class="home-actions">
          ${this.savedOnReturn && this.run ? '<div class="save-note" role="status">この図から再開できます</div>' : ''}
          ${cont}
          <button class="${this.run ? 'home-link dim' : 'prologue-trigger-btn'}" id="btn-open-curtain" data-testid="btn-open-curtain">${this.run ? 'はじめから' : returned ? 'もう一度、縫う' : 'はじめる'}</button>
          <button class="home-link dim" id="btn-nights" data-testid="btn-nights">図譜</button>
          <button class="home-link dim" id="btn-records">記録</button>
          <button class="home-link dim privacy-link" id="btn-privacy">プライバシー</button>
          ${returned ? '<button class="home-link dim" id="btn-rewatch-atlas">還った夜</button>' : ''}
        </div>
      </div>
    `);

    this.frame.querySelector('#home-sound')?.addEventListener('click', event => {
      this.frame.querySelector<HTMLButtonElement>('#btn-sound')!.click();
      (event.currentTarget as HTMLElement).textContent = '音 ' + (this.record.soundOn ? '入' : '切');
    });
    this.frame.querySelector('#btn-open-curtain')?.addEventListener('click', () => {
      this.requestNewNight(1);
    });
    this.frame.querySelector('#btn-continue')?.addEventListener('click', () => this.continueRun());
    this.frame.querySelector('#btn-nights')?.addEventListener('click', () => {
      sound.unlock();
      sound.playThreadTick(3);
      this.renderMenu('nights');
    });
    this.frame.querySelector('#btn-records')?.addEventListener('click', () => {
      sound.unlock();
      sound.playThreadTick(4);
      this.renderMenu('records');
    });
    this.frame.querySelector('#btn-privacy')?.addEventListener('click', () => {
      sound.unlock();
      sound.playThreadTick(1);
      this.renderMenu('privacy');
    });
    this.frame.querySelector('#btn-rewatch-atlas')?.addEventListener('click', () => {
      sound.unlock();
      this.renderAtlasComplete();
    });
  }

  private renderPrivacy(): void {
    this.renderMenuHost(`
      <div class="menu-sheet" data-testid="privacy-sheet">
        <div class="menu-head">
          <button class="text-back" id="btn-back-home">‹ ホーム</button>
          <div class="menu-title">プライバシー</div>
          <div class="menu-spacer"></div>
        </div>
        <p class="menu-lead">進行と能力は端末に保存します。図別ランキングには匿名で参加します。</p>
        <div class="record-list privacy-points">
          <div><span>保存</span><strong>進行・能力は端末内</strong></div>
          <div><span>通信</span><strong>図番号と成績を匿名で送信</strong></div>
          <div><span>広告</span><strong>復活時に任意で視聴</strong></div>
          <div><span>子ども向け</span><strong>対象外</strong></div>
        </div>
        <p class="menu-lead">進行と記録はこの端末に保存されます。詳しくはプライバシーポリシーをご覧ください。</p>
        ${privacyOptionsRequired ? '<button class="home-link" id="ad-privacy">広告のプライバシー設定</button>' : ''}
        <button class="home-link dim" id="btn-policy">全文を開く</button>
      </div>
    `);
    this.frame.querySelector('#ad-privacy')?.addEventListener('click', () => void showAdPrivacyOptions());
    this.frame.querySelector('#btn-policy')?.addEventListener('click', () => {
      this.renderMenuHost(`
        <div class="menu-sheet">
          <div class="menu-head"><button class="text-back" id="btn-policy-back">戻る</button></div>
          <iframe class="policy-document" title="プライバシーポリシー" src="./privacy.html"></iframe>
        </div>
      `);
      this.frame.querySelector('#btn-policy-back')?.addEventListener('click', () => this.renderPrivacy());
    });
    this.frame.querySelector('#btn-back-home')?.addEventListener('click', () => this.renderMenu('home'));
  }

  private renderNightSelect(): void {
    const count = nightSelectCount(this.record);
    const blocks: string[] = [];
    let lastPlate = -1;
    for (let n = 1; n <= count; n++) {
      const bp = getStageBlueprint(n);
      const plate = Math.floor((n - 1) / 12);
      if (plate !== lastPlate) {
        lastPlate = plate;
        const season = SEASON_PLATE[bp.season];
        blocks.push(`<div class="atlas-season">${season.jp}</div>`);
      }
      const open = isNightUnlocked(n, this.record);
      const nextLocked = !open && isNightUnlocked(n - 1, this.record);
      const grand = isGrandBossStage(n);
      const mid = isMidBossStage(n);
      const cleared = n <= this.record.highestCleared;
      const best = this.record.bestChainByStage[String(n)];
      const cls = [
        'night-cell',
        open ? '' : 'locked',
        nextLocked ? 'next-unlock' : '',
        grand ? 'boss' : '',
        mid ? 'mid' : '',
        cleared ? 'cleared' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const kicker = grand ? '大ボス' : mid ? '中ボス' : bp.archetype === 'CONSTELLATION' ? '星座' : '';
      blocks.push(`
        <button class="${cls}" data-night="${n}" ${open ? '' : 'disabled'} data-testid="night-${n}">
          ${cleared ? this.figureSvg(n, 156, 92) : '<span class="night-glyph-empty"></span>'}
          <em>${this.cap(n)}</em>
          <strong>${open ? bp.title : '—'}</strong>
          <span>${nextLocked ? `「${getStageBlueprint(n - 1).title}」を縫うと開く` : kicker}</span>
          ${best ? `<b>${best}</b>` : ''}
        </button>
      `);
    }

    const latest = this.record.highestCleared;
    const latestBp = latest > 0 ? getStageBlueprint(latest) : null;
    const hero = latestBp
      ? `<div class="atlas-hero">${this.figureSvg(latest, 280, 150, 'hero-glyph')}<div class="atlas-hero-cap">${this.cap(latest)}　${latestBp.title}</div></div>`
      : '';

    this.renderMenuHost(`
      <div class="menu-sheet" data-testid="night-select">
        <div class="menu-head">
          <button class="text-back" id="btn-back-home">‹ ホーム</button>
          <div class="menu-title">図譜</div>
          <div class="menu-spacer"></div>
        </div>
        <p class="menu-lead">縫い終わった図だけ、星の形が残る。</p>
        ${hero}
        <div class="night-grid atlas-index">${blocks.join('')}</div>
      </div>
    `);

    this.frame.querySelector('#btn-back-home')?.addEventListener('click', () => this.renderMenu('home'));
    this.frame.querySelectorAll('[data-night]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = Number((btn as HTMLElement).dataset.night);
        if (!n || !isNightUnlocked(n, this.record)) return;
        this.requestNewNight(n, this.run?.ranks ?? this.record.ranks ?? emptyRanks());
      });
    });
  }

  private rankingRows(stage: number, current?: RankedClear): string {
    const entries = this.record.clearsByStage[stage] ?? [];
    return rankClears(entries).map(({ entry, rank }) => {
      const here = entry === current;
      return `<div class="rank-row ${here ? 'here' : ''}">
        <span class="rank-i">${rank}位</span>
        <span>${escapeText(entry.grade.jp)}${here ? '・今回' : ''}<small>${entry.peakPearls}珠で${entry.peakChain}コンボ · ${(entry.peakChain / entry.peakPearls).toLocaleString('ja-JP', {maximumFractionDigits: 2})}倍</small></span>
        <span><strong>最大 ${entry.maxCombo}</strong><small>${new Date(entry.at).toLocaleDateString('ja-JP')}</small></span>
      </div>`;
    }).join('');
  }

  private async showShared(host: HTMLElement, stage: number, offset = 0) {
    const panel = document.createElement('div');
    host.replaceChildren(panel);
    panel.textContent = 'ランキングを読み込み中…';
    try {
      const board = await this.shared.board(stage, offset);
      if (!panel.isConnected) return;
      const rows = board.rows.map(row => `<div class="rank-row ${row.mine ? 'here' : ''}">
        <span class="rank-i">${row.rank}位</span><span>${(row.mine ? 'あなた ' : '星詠み ') + escapeText(row.label)}
        <small>${magnitudeOf(row.chain, row.pearls).jp} · ${(row.chain / row.pearls).toLocaleString('ja-JP', {maximumFractionDigits: 2})}倍</small></span>
        <strong>最大 ${row.combo}</strong></div>`).join('');
      panel.innerHTML = `<p>${board.total ? (board.own ? 'あなたは' + board.own + '位 ／ ' : '') + board.total + '人参加' : 'まだ参加者はいません。'}</p>${rows}
        ${offset ? '<button class="home-link" data-prev>前の25人</button>' : ''}
        ${offset + 25 < board.total ? '<button class="home-link" data-next>次の25人</button>' : ''}`;
      panel.querySelector('[data-prev]')?.addEventListener('click', () => this.showShared(host, stage, offset - 25));
      panel.querySelector('[data-next]')?.addEventListener('click', () => this.showShared(host, stage, offset + 25));
    } catch {
      panel.innerHTML = '<p>ランキングに接続できません。成績は端末に保存されています。</p><button class="home-link">再読み込み</button>';
      panel.querySelector('button')?.addEventListener('click', () => this.showShared(host, stage, offset));
    }
  }

  private renderRecords(): void {
    const stages = Array.from({length: CAMPAIGN_LENGTH}, (_, i) => i + 1);
    const selected = Math.min(CAMPAIGN_LENGTH, this.run?.stage ?? this.record.highestStage);
    const options = stages.map(stage => `<option value="${stage}" ${stage === selected ? 'selected' : ''}>${this.cap(stage)}　${getStageBlueprint(stage).title}</option>`).join('');
    const history = this.record.ledger.map(e => `<div class="rank-row"><span>${this.cap(e.stage)}</span><span>${escapeText(e.title)}<small>${new Date(e.at).toLocaleDateString('ja-JP')}</small></span><strong>${e.chain}コンボ</strong></div>`).join('');
    this.renderMenuHost(`
      <div class="menu-sheet records-sheet">
        <div class="menu-head">
          <button class="text-back" id="btn-back-home">‹ ホーム</button>
          <div class="menu-title">記録</div><div class="menu-spacer"></div>
        </div>
        <div class="record-list">
          <div><span>いちばん奥の図</span><strong>${this.record.highestCleared > 0 ? this.cap(this.record.highestCleared) : '—'}</strong></div>
          <div><span>通算最大コンボ</span><strong>${this.record.longestResonance}</strong></div>
          <div><span>クリア回数</span><strong>${this.record.totalClears}</strong></div>
          <div><span>開いた夜</span><strong>${this.record.runsPlayed}</strong></div>
          ${this.record.atlasComplete ? '<div><span>全天</span><strong>還</strong></div>' : ''}
        </div>
        <h3>図別・歴代ランキング</h3>
        <label class="stage-picker">図を選ぶ <select id="rank-stage">${options}</select></label>
        <p>この図を遊んだ全員の最高コンボ倍率順。同じ倍率は同順位です。</p>
        <div class="shared-ranks" aria-live="polite"></div>
        <details><summary>この端末のクリア履歴</summary><div class="stage-ranks">${this.rankingRows(selected) || 'この図のクリア履歴はありません。'}</div></details>
        ${history ? `<details><summary>旧記録の履歴（${this.record.ledger.length}件）</summary><p>旧版で保存した、クリア時の一投のコンボ数です。</p>${history}</details>` : ''}
      </div>
    `);
    this.frame.querySelector('#btn-back-home')?.addEventListener('click', () => this.renderMenu('home'));
    const sharedHost = this.frame.querySelector<HTMLElement>('.shared-ranks')!;
    void this.showShared(sharedHost, selected);
    this.frame.querySelector<HTMLSelectElement>('#rank-stage')?.addEventListener('change', event => {
      const stage = Number((event.currentTarget as HTMLSelectElement).value);
      const list = this.frame.querySelector('.stage-ranks');
      if (list) list.innerHTML = this.rankingRows(stage) || 'この図のクリア履歴はありません。';
      void this.showShared(sharedHost, stage);
    });
  }

  private renderClearToast(info: StageClearInfo, result: ReturnType<typeof noteClear>): void {
    const host = this.frame.querySelector('#ceremony-host') as HTMLElement;
    const { entry, previousBest } = result;
    const improved = result.total > 1 && info.maxCombo > previousBest;
    host.innerHTML = `
      <div class="clear-toast" data-testid="clear-toast">
        <section class="clear-card atlas-clear" aria-label="ラウンド結果">
          <div class="clear-kicker">${this.cap(info.stage)}</div>
          <div class="clear-title">${info.title}</div>
          <div class="round-grade">ラウンド最高等級<strong>${entry.grade.jp}</strong></div>
          <table class="result-stats"><tbody>
            <tr><th>最高等級の一投</th><td>${entry.peakPearls}珠 · ${entry.peakChain}コンボ</td></tr>
            <tr><th>最大コンボ</th><td>${improved ? '<small class="best-note">自己ベスト更新</small>' : ''}${entry.maxCombo}</td></tr>
            ${result.newNight ? '<tr><th>図譜</th><td>初収録</td></tr>' : ''}
            ${!isCampaignFinale(info.stage) ? `<tr><th>次の基礎ダメージ</th><td class="damage-change">${formatCombatValue(info.pearlDamage)} → ${formatCombatValue(info.nextPearlDamage)}</td></tr>` : ''}
          </tbody></table>
          <details id="round-ranking"><summary>この図の全体ランキングを見る</summary><div class="stage-ranks"></div></details>
          <button class="prologue-trigger-btn" data-testid="result-next">${isCampaignFinale(info.stage) ? '還った星図を見る' : '次の図へ'}</button>
          <div class="result-links"><button data-result-retry>再プレイ</button><button data-result-home>ホーム</button></div>
        </section>
      </div>`;
    host.querySelector('details')?.addEventListener('toggle', event => {
      const details = event.currentTarget as HTMLDetailsElement;
      if (details.open) void this.showShared(details.querySelector<HTMLElement>('.stage-ranks')!, info.stage);
    });
    host.querySelector('[data-result-retry]')?.addEventListener('click', () => {
      const snap = this.engine.exportRun();
      this.clearCeremonyModal();
      if (snap.awaitingAbility) this.engine.chooseAbilityBeforeReplay();
      else this.startNewNight(info.stage, snap.ranks, snap.replayPearls);
    });
    host.querySelector('[data-result-home]')?.addEventListener('click', () => {
      const snap = this.engine.exportRun();
      if (isCampaignFinale(info.stage)) {
        this.record.atlasComplete = true;
        saveRecord(this.record);
        clearRun();
      } else {
        saveRun(snap.awaitingAbility ? snap : { ...snap, stage: info.stage + 1, replayPearls: undefined, roundScore: undefined });
      }
      this.goHome(false);
    });
    host.querySelector('[data-testid=result-next]')?.addEventListener('click', () => {
      this.clearCeremonyModal();
      this.engine.skipClearHold();
    });
  }

  private rollThreeAbilities(stageCleared: number): void {
    const eligible = ABILITIES.filter(
      (ab) =>
        ab.minStageToAppear <= stageCleared &&
        (this.engine.ranks[ab.id] ?? 0) < ab.maxRank
    );

    const shuffle = <T>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const mixed = shuffle(eligible);
    this.choices = mixed.slice(0, 3);
  }

  private renderAwakeningModal(stageCleared: number): void {
    const bossBonus = isBossStage(stageCleared);
    const fig = constellationForStage(stageCleared);
    const kicker = bossBonus
      ? `${fig.title}の核を割った`
      : `${fig.title}を縫った`;
    const host = this.frame.querySelector('#ceremony-host') as HTMLElement;
    host.innerHTML = `
      <div class="ceremony-modal" data-testid="interlude-modal">
        <div class="ceremony-heading">
          <div class="ceremony-kicker">${kicker}</div>
          <div class="ceremony-title">どの線を継ぐ</div>
          <div class="ceremony-sub">星図に、一本足す</div>
        </div>

        <div class="talisman-list">
          ${this.choices
            .map((ab, idx) => {
              const curRank = this.engine.ranks[ab.id] ?? 0;
              const isNew = curRank === 0;
              const badgeText = isNew
                  ? '新しい線'
                : `${curRank} → ${curRank + 1}`;
              const desc =
                ab.rankDescriptions[Math.min(ab.rankDescriptions.length - 1, curRank)] ??
                ab.rankDescriptions[0];

              return `
                <button class="talisman-plate" data-ins-idx="${idx}" data-testid="talisman-${idx}">
                  <div class="talisman-sigil">${ab.sigilSvg}</div>
                  <div class="talisman-body">
                    <div class="talisman-name-row">
                      <span class="talisman-name">${ab.kanjiTitle}</span>
                      <span class="talisman-badge ${isNew ? 'is-new' : ''}">${badgeText}</span>
                    </div>
                    <div class="talisman-effect">${desc}</div>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    host.querySelectorAll('[data-ins-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.insIdx);
        const picked = this.choices[idx];
        if (picked) {
          sound.playKintsugiConvergence();
          this.engine.inscribeAbility(picked.id);
          this.clearCeremonyModal();
          this.engine.proceedAfterAwakening();
        }
      });
    });
  }

  private renderBrokenModal(stage: number, maxCombo: number): void {
    const host = this.frame.querySelector('#ceremony-host') as HTMLElement;
    host.innerHTML = `
      <div class="clear-toast" data-testid="broken-modal">
        <section class="clear-card atlas-clear" aria-label="ラウンド失敗">
          <div class="clear-kicker">${this.cap(stage)}　${getStageBlueprint(stage).title}</div>
          <h2 class="clear-title">ラウンド失敗</h2>
          <p>星が地平線に届きました。</p>
          <table class="result-stats"><tbody><tr><th>最大コンボ</th><td>${maxCombo}</td></tr></tbody></table>
          <button class="lamp-revive" data-revive ${!rewardAdsConfigured || this.engine.revivesUsed >= 3 ? 'disabled' : ''}>
            広告を見て灯で復活　残り${3 - this.engine.revivesUsed}回
          </button>
          <small data-ad-status role="status">${this.engine.revivesUsed >= 3 ? 'この挑戦の灯は使い切りました。' : !rewardAdsConfigured ? '現在、広告の配信はありません。' : '視聴完了で、残った星の盤面から続けます。'}</small>
          <button class="prologue-trigger-btn" data-testid="btn-mend-again">再プレイ</button>
          <div class="result-links"><button data-result-home>ホーム</button></div>
        </section>
      </div>`;
    const revive = host.querySelector<HTMLButtonElement>('[data-revive]')!;
    const status = host.querySelector<HTMLElement>('[data-ad-status]')!;
    revive.addEventListener('click', async () => {
      if (revive.disabled) return;
      const buttons = host.querySelectorAll<HTMLButtonElement>('button');
      buttons.forEach(button => button.disabled = true);
      status.textContent = '広告を読み込んでいます…';
      try {
        const earned = await showRewarded();
        if (!revive.isConnected) return;
        if (earned && this.engine.phase === 'SHATTERED') {
          this.playing = true;
          this.engine.reviveWithLamp();
        } else {
          status.textContent = '視聴を完了すると復活できます。';
        }
      } catch {
        status.textContent = '広告を表示できませんでした。灯の回数は消費されていません。';
      } finally {
        if (revive.isConnected) buttons.forEach(button => button.disabled = false);
      }
    });
    host.querySelector('[data-testid=btn-mend-again]')?.addEventListener('click', () => {
      this.clearCeremonyModal();
      this.continueRun();
    });
    host.querySelector('[data-result-home]')?.addEventListener('click', () => this.goHome(false));
  }

  private clearCeremonyModal(): void {
    const host = this.frame.querySelector('#ceremony-host') as HTMLElement;
    if (host) host.innerHTML = '';
  }
}
