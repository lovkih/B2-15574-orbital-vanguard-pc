import { COMBO_SPEC, PLAYER_SPEC, type WeaponId } from '../config/gameData';
import type { GameSnapshot } from '../sim/types';

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onToggleMute: () => boolean;
}

export type ProjectFn = (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };

interface EnemyBarDom {
  wrap: HTMLDivElement;
  hpFill: HTMLDivElement;
  shieldTrack?: HTMLDivElement;
  shieldFill?: HTMLDivElement;
}

export class Hud {
  private readonly hudRoot = document.getElementById('hud')!;
  private readonly titleOverlay = document.getElementById('title-overlay')!;
  private readonly pauseOverlay = document.getElementById('pause-overlay')!;
  private readonly resultOverlay = document.getElementById('result-overlay')!;
  private readonly loadingOverlay = document.getElementById('loading-overlay');
  private readonly hitVignette = document.getElementById('hit-vignette')!;
  private readonly enemyBarsLayer = document.getElementById('enemy-bars-layer')!;

  private readonly hpText = document.getElementById('hp-text')!;
  private readonly hpFill = document.getElementById('hp-fill')!;
  private readonly dashText = document.getElementById('dash-text')!;
  private readonly dashFill = document.getElementById('dash-fill')!;
  private readonly waveText = document.getElementById('wave-text')!;
  private readonly enemiesText = document.getElementById('enemies-text')!;
  private readonly comboText = document.getElementById('combo-text')!;
  private readonly comboFill = document.getElementById('combo-fill')!;
  private readonly scoreText = document.getElementById('score-text')!;
  private readonly waveBanner = document.getElementById('wave-banner')!;
  private readonly muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;
  private readonly pauseBtn = document.getElementById('pause-btn') as HTMLButtonElement;

  private readonly resultBadge = document.getElementById('result-badge')!;
  private readonly resultTitle = document.getElementById('result-title')!;
  private readonly finalScore = document.getElementById('final-score')!;
  private readonly finalKills = document.getElementById('final-kills')!;
  private readonly finalCombo = document.getElementById('final-combo')!;
  private readonly finalTime = document.getElementById('final-time')!;

  private readonly weaponButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.weapon-slot'));
  private readonly enemyBarPool = new Map<number, EnemyBarDom>();
  private hitFlashTimerId: number | null = null;

  constructor(callbacks: HudCallbacks) {
    const bindBtn = (id: string, fn: () => void): void => {
      const btn = document.getElementById(id) as HTMLButtonElement | null;
      btn?.addEventListener('click', () => {
        btn.blur();
        fn();
      });
    };

    bindBtn('start-btn', callbacks.onStart);
    bindBtn('restart-btn', callbacks.onRestart);
    bindBtn('resume-btn', callbacks.onTogglePause);
    bindBtn('pause-restart-btn', callbacks.onRestart);
    bindBtn('pause-btn', callbacks.onTogglePause);

    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.blur();
      const muted = callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '音效: 关' : '音效: 开';
    });

    for (const btn of this.weaponButtons) {
      btn.addEventListener('click', () => {
        btn.blur();
        const w = btn.dataset.weapon as WeaponId | undefined;
        if (w) callbacks.onSelectWeapon(w);
      });
    }
  }

  public hideLoading(): void {
    this.loadingOverlay?.classList.add('hidden');
  }

  public reset(): void {
    if (this.hitFlashTimerId !== null) {
      window.clearTimeout(this.hitFlashTimerId);
      this.hitFlashTimerId = null;
    }
    this.hitVignette.classList.remove('flash');
    for (const [, dom] of this.enemyBarPool) {
      dom.wrap.remove();
    }
    this.enemyBarPool.clear();
  }

  public triggerHitFlash(): void {
    this.hitVignette.classList.add('flash');
    if (this.hitFlashTimerId !== null) {
      window.clearTimeout(this.hitFlashTimerId);
    }
    this.hitFlashTimerId = window.setTimeout(() => {
      this.hitVignette.classList.remove('flash');
      this.hitFlashTimerId = null;
    }, 140);
  }

  public update(snap: GameSnapshot, projectFn?: ProjectFn): void {
    this.titleOverlay.classList.toggle('hidden', snap.phase !== 'title');
    this.pauseOverlay.classList.toggle('hidden', snap.phase !== 'paused');
    this.hudRoot.classList.toggle('hidden', snap.phase === 'title');
    this.resultOverlay.classList.toggle('hidden', snap.phase !== 'victory' && snap.phase !== 'gameover');
    this.pauseBtn.textContent = snap.phase === 'paused' ? '继续 [P]' : '暂停 [P]';

    const hpPct = Math.max(0, Math.min(100, (snap.player.hp / snap.player.maxHp) * 100));
    const lowHpTag = snap.player.hp > 0 && snap.player.hp <= 30 ? ' [危急]' : '';
    this.hpText.textContent = `${snap.player.hp} / ${snap.player.maxHp}${lowHpTag}`;
    this.hpFill.style.width = `${hpPct}%`;
    this.hpFill.classList.toggle('low', snap.player.hp <= 30);

    const dashReadyPct =
      snap.player.dashActive
        ? 100
        : Math.max(
            0,
            Math.min(100, ((PLAYER_SPEC.dashCooldown - snap.player.dashCooldown) / PLAYER_SPEC.dashCooldown) * 100)
          );
    this.dashFill.style.width = `${dashReadyPct}%`;
    this.dashText.textContent = snap.player.dashActive
      ? '无敌冲刺中!'
      : snap.player.dashCooldown > 0
        ? `${snap.player.dashCooldown.toFixed(1)}s`
        : '就绪 READY';

    this.waveText.textContent = `WAVE ${snap.wave} / ${snap.maxWaves}`;
    this.enemiesText.textContent =
      snap.pendingSpawns > 0 ? `${snap.waveRemaining} (增援${snap.pendingSpawns})` : String(snap.waveRemaining);
    this.comboText.textContent = `${snap.comboMultiplier.toFixed(2)}x`;
    const comboPct = snap.combo > 0 ? Math.max(0, Math.min(100, (snap.comboTimer / COMBO_SPEC.windowSec) * 100)) : 0;
    this.comboFill.style.width = `${comboPct}%`;
    this.scoreText.textContent = String(snap.score);

    if (snap.phase === 'playing' && snap.waveBannerTimer > 0) {
      this.waveBanner.textContent = snap.waveLabel;
      this.waveBanner.classList.remove('hidden');
    } else {
      this.waveBanner.classList.add('hidden');
    }

    for (const btn of this.weaponButtons) {
      btn.classList.toggle('active', btn.dataset.weapon === snap.player.weaponId);
    }

    this.updateEnemyBars(snap, projectFn);

    if (snap.phase === 'victory' || snap.phase === 'gameover') {
      const won = snap.phase === 'victory';
      this.resultBadge.textContent = won ? 'MISSION COMPLETE' : 'MECH DESTROYED';
      this.resultTitle.textContent = won ? '任务胜利 · 全 3 波肃清' : '任务失败 · 机甲损毁';
      this.finalScore.textContent = String(snap.score);
      this.finalKills.textContent = String(snap.kills);
      this.finalCombo.textContent = `${snap.maxCombo} 连杀`;
      this.finalTime.textContent = `${snap.elapsedSec.toFixed(1)}s`;
    }
  }

  private updateEnemyBars(snap: GameSnapshot, projectFn?: ProjectFn): void {
    const showLayer = snap.phase === 'playing' && Boolean(projectFn);
    this.enemyBarsLayer.classList.toggle('hidden', !showLayer);
    if (!showLayer || !projectFn) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const safeTop = 90;
    const safeBottom = Math.max(safeTop + 20, vh - 96);

    const activeIds = new Set<number>();
    for (const e of snap.enemies) {
      const shouldShow = e.type === 'shield_elite' || e.hp < e.maxHp || e.shield < e.maxShield;
      if (!shouldShow) continue;

      const screenPos = projectFn(e.x, e.type === 'shield_elite' ? 2.65 : 2.1, e.z);
      if (!screenPos.visible) continue;

      const cx = Math.max(42, Math.min(vw - 42, screenPos.x));
      const cy = Math.max(safeTop, Math.min(safeBottom, screenPos.y));

      activeIds.add(e.id);
      let dom = this.enemyBarPool.get(e.id);
      if (!dom) {
        const wrap = document.createElement('div');
        wrap.className = e.type === 'shield_elite' ? 'enemy-bar-wrap elite' : 'enemy-bar-wrap';

        let shieldTrack: HTMLDivElement | undefined;
        let shieldFill: HTMLDivElement | undefined;
        if (e.maxShield > 0) {
          shieldTrack = document.createElement('div');
          shieldTrack.className = 'enemy-bar-track';
          shieldFill = document.createElement('div');
          shieldFill.className = 'enemy-bar-fill shield';
          shieldTrack.appendChild(shieldFill);
          wrap.appendChild(shieldTrack);
        }

        const hpTrack = document.createElement('div');
        hpTrack.className = 'enemy-bar-track';
        const hpFill = document.createElement('div');
        hpFill.className = 'enemy-bar-fill hp';
        hpTrack.appendChild(hpFill);
        wrap.appendChild(hpTrack);

        this.enemyBarsLayer.appendChild(wrap);
        dom = { wrap, hpFill, shieldTrack, shieldFill };
        this.enemyBarPool.set(e.id, dom);
      }

      dom.wrap.style.left = `${Math.round(cx)}px`;
      dom.wrap.style.top = `${Math.round(cy)}px`;
      dom.hpFill.style.width = `${Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100))}%`;
      if (dom.shieldTrack && dom.shieldFill && e.maxShield > 0) {
        dom.shieldTrack.style.display = e.shield > 0 ? 'block' : 'none';
        dom.shieldFill.style.width = `${Math.max(0, Math.min(100, (e.shield / e.maxShield) * 100))}%`;
      }
    }

    for (const [id, dom] of this.enemyBarPool) {
      if (!activeIds.has(id)) {
        dom.wrap.remove();
        this.enemyBarPool.delete(id);
      }
    }
  }
}
