import { saveRecord, type KintsugiRecord, type RoundScore } from './kintsugiData';

const api = 'https://hoshi-tsugi-rankings.gravity-four-d1-ycdu9q.workers.dev/stages/';
export interface SharedState {
  token: string;
  best: Record<number, RoundScore>;
  pending: Record<number, boolean>;
}
interface RankRow { rank: number; label: string; mine: number; chain: number; pearls: number; combo: number }
export interface Board { total: number; own: number | null; rows: RankRow[] }

export class SharedRanks {
  private state: SharedState;
  private sending?: Promise<void>;
  constructor(private record: KintsugiRecord) {
    const existing = record.shared;
    this.state = record.shared ??= {
      token: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''),
      best: {}, pending: {},
    };
    if (!existing) {
      for (const [stage, clears] of Object.entries(record.clearsByStage)) {
        for (const clear of clears) this.updateBest(Number(stage), clear);
      }
      saveRecord(record);
    }
    window.addEventListener('online', () => void this.sync());
    void this.sync();
  }

  private updateBest(stage: number, score: RoundScore) {
    const prev = this.state.best[stage];
    const higher = !prev || score.peakChain * prev.peakPearls > prev.peakChain * score.peakPearls;
    if (!higher && score.maxCombo <= prev.maxCombo) return false;
    this.state.best[stage] = {
      peakChain: higher ? score.peakChain : prev.peakChain,
      peakPearls: higher ? score.peakPearls : prev.peakPearls,
      maxCombo: Math.max(prev?.maxCombo ?? 0, score.maxCombo),
    };
    this.state.pending[stage] = true;
    return true;
  }

  note(stage: number, score?: RoundScore) {
    if (!score) return;
    if (this.updateBest(stage, score)) saveRecord(this.record);
    void this.sync();
  }

  private async request(stage: number, init: RequestInit, offset = 0) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(api + stage + '?offset=' + offset, {
        ...init, signal: controller.signal, credentials: 'omit',
        headers: { Authorization: 'Bearer ' + this.state.token, ...init.headers },
      });
      if (!res.ok) throw new Error('ranking request failed');
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  sync() {
    if (!this.sending && Object.keys(this.state.pending).length) {
      this.sending = this.flush().catch(() => {}).finally(() => { this.sending = undefined; });
    }
    return this.sending;
  }

  private async flush() {
    while (Object.keys(this.state.pending).length) {
      const stage = Number(Object.keys(this.state.pending)[0]);
      const score = this.state.best[stage];
      await this.request(stage, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(score) });
      if (this.state.best[stage] === score) {
        delete this.state.pending[stage];
        saveRecord(this.record);
      }
    }
  }

  async board(stage: number, offset: number): Promise<Board> {
    await this.sync();
    if (this.state.pending[stage]) throw new Error('pending score');
    return this.request(stage, {}, offset);
  }
}
