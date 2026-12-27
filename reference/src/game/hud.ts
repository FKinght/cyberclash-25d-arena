import type { CombatEvent, FighterId, MatchSnapshot } from '../sim/types.js'

export class Hud {
  private p1Trail = 100
  private p2Trail = 100
  private lastBanner = ''
  private p1ShakeTimer = 0
  private p2ShakeTimer = 0

  private readonly el = (id: string) => document.getElementById(id)!

  private readonly p1Hp = this.el('p1-hp')
  private readonly p2Hp = this.el('p2-hp')
  private readonly p1HpTrail = this.el('p1-hp-trail')
  private readonly p2HpTrail = this.el('p2-hp-trail')
  private readonly p1Frame = this.p1Hp.parentElement!
  private readonly p2Frame = this.p2Hp.parentElement!
  private readonly p1Name = this.el('p1-name')
  private readonly p2Name = this.el('p2-name')
  private readonly p1Pips = this.el('p1-pips')
  private readonly p2Pips = this.el('p2-pips')
  private readonly p1Super = this.el('p1-super')
  private readonly p2Super = this.el('p2-super')
  private readonly p1SuperText = this.el('p1-super-text')
  private readonly p2SuperText = this.el('p2-super-text')
  private readonly p1SuperReady = this.el('p1-super-ready')
  private readonly p2SuperReady = this.el('p2-super-ready')
  private readonly p1Combo = this.el('p1-combo')
  private readonly p2Combo = this.el('p2-combo')
  private readonly popups = this.el('combat-popups')
  private readonly timer = this.el('timer')
  private readonly roundLabel = this.el('round-label')
  private readonly banner = this.el('banner')
  private readonly menuOverlay = this.el('menu-overlay')
  private readonly pauseOverlay = this.el('pause-overlay')
  private readonly settlementOverlay = this.el('settlement-overlay')
  private readonly battleHud = this.el('battle-hud')
  private readonly winnerTitle = this.el('winner-title')
  private readonly finalScore = this.el('final-score')
  private readonly roundList = this.el('round-list')
  private readonly maxComboStat = this.el('max-combo-stat')
  private readonly hitboxBadge = this.el('hitbox-badge')
  private readonly soundBtn = this.el('sound-btn')
  private readonly qualityBtn = this.el('quality-btn')

  updatePreferences(muted: boolean, highQuality: boolean, hitboxesVisible: boolean): void {
    this.soundBtn.textContent = muted ? '静音 [M]' : '音效 [M]'
    this.soundBtn.classList.toggle('is-muted', muted)
    this.qualityBtn.textContent = highQuality ? '高清 [Q]' : '流畅 [Q]'
    this.hitboxBadge.textContent = hitboxesVisible ? '判定框 ON [H]' : '判定框 OFF [H]'
    this.hitboxBadge.classList.toggle('is-active', hitboxesVisible)
  }

  updateSelection(p1Id: FighterId, p2Id: FighterId): void {
    for (const id of ['vanguard', 'striker'] as const) {
      document.getElementById(`select-p1-${id}`)?.classList.toggle('is-selected', p1Id === id)
      document.getElementById(`select-p2-${id}`)?.classList.toggle('is-selected', p2Id === id)
    }
  }

  private spawnPopup(side: 'p1' | 'p2', text: string, kind: 'dmg' | 'heavy' | 'super' | 'guard'): void {
    const node = document.createElement('div')
    node.className = `popup-tag popup-${side} popup-${kind}`
    node.textContent = text
    this.popups.appendChild(node)
    // Trim excess popups during rapid combos.
    while (this.popups.children.length > 6) {
      this.popups.removeChild(this.popups.firstChild!)
    }
    window.setTimeout(() => node.remove(), 680)
  }

  handleEvents(events: CombatEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'hit') {
        if (ev.defender === 'p1') this.p1ShakeTimer = 0.16
        else this.p2ShakeTimer = 0.16
        const label = ev.isSuper ? `SUPER! -${ev.damage}` : ev.isHeavy ? `CRIT -${ev.damage}` : `-${ev.damage}`
        this.spawnPopup(ev.defender, label, ev.isSuper ? 'super' : ev.isHeavy ? 'heavy' : 'dmg')
      } else if (ev.type === 'block') {
        this.spawnPopup(ev.defender, ev.chipDamage > 0 ? `GUARD -${ev.chipDamage}` : 'GUARD!', 'guard')
      }
    }
  }

  private renderPips(el: HTMLElement, wins: number, total: number, isP1: boolean): void {
    const key = `${wins}/${total}`
    if (el.dataset.key === key) return
    el.dataset.key = key
    el.innerHTML = ''
    for (let i = 0; i < total; i++) {
      const pip = document.createElement('span')
      pip.className = 'pip' + (i < wins ? (isP1 ? ' lit-p1' : ' lit-p2') : '')
      el.appendChild(pip)
    }
  }

  update(snap: MatchSnapshot, dt: number): void {
    const inMenu = snap.phase === 'menu'
    const inSettlement = snap.phase === 'match_over'
    this.menuOverlay.classList.toggle('hidden', !inMenu)
    this.battleHud.classList.toggle('hidden', inMenu)
    this.pauseOverlay.classList.toggle('hidden', !snap.paused)
    this.settlementOverlay.classList.toggle('hidden', !inSettlement)

    this.p1Name.textContent = `${snap.p1.codename} · ${snap.p1.name.toUpperCase()}`
    this.p2Name.textContent = `${snap.p2.name.toUpperCase()} · ${snap.p2.codename}`

    // HP bars + trailing damage bar + hit shake pulse.
    const p1Pct = Math.max(0, Math.min(100, (snap.p1.hp / snap.p1.maxHp) * 100))
    const p2Pct = Math.max(0, Math.min(100, (snap.p2.hp / snap.p2.maxHp) * 100))
    this.p1Trail = p1Pct < this.p1Trail ? Math.max(p1Pct, this.p1Trail - dt * 36) : p1Pct
    this.p2Trail = p2Pct < this.p2Trail ? Math.max(p2Pct, this.p2Trail - dt * 36) : p2Pct
    this.p1Hp.style.width = `${p1Pct.toFixed(1)}%`
    this.p2Hp.style.width = `${p2Pct.toFixed(1)}%`
    this.p1HpTrail.style.width = `${this.p1Trail.toFixed(1)}%`
    this.p2HpTrail.style.width = `${this.p2Trail.toFixed(1)}%`

    if (this.p1ShakeTimer > 0) this.p1ShakeTimer = Math.max(0, this.p1ShakeTimer - dt)
    if (this.p2ShakeTimer > 0) this.p2ShakeTimer = Math.max(0, this.p2ShakeTimer - dt)
    this.p1Frame.classList.toggle('is-hit', this.p1ShakeTimer > 0)
    this.p2Frame.classList.toggle('is-hit', this.p2ShakeTimer > 0)

    this.renderPips(this.p1Pips, snap.p1Wins, snap.roundsToWin, true)
    this.renderPips(this.p2Pips, snap.p2Wins, snap.roundsToWin, false)

    const m1 = Math.round(snap.p1.superMeter)
    const m2 = Math.round(snap.p2.superMeter)
    this.p1Super.style.width = `${m1}%`
    this.p2Super.style.width = `${m2}%`
    this.p1SuperText.textContent = `${m1}%`
    this.p2SuperText.textContent = `${m2}%`
    this.p1SuperReady.classList.toggle('hidden', m1 < 100)
    this.p2SuperReady.classList.toggle('hidden', m2 < 100)

    this.timer.textContent = String(Math.ceil(snap.timerSeconds)).padStart(2, '0')
    this.roundLabel.textContent = `ROUND ${snap.round}`

    if (snap.p1.comboCount >= 2) {
      this.p1Combo.classList.remove('hidden')
      this.p1Combo.innerHTML = `<strong>${snap.p1.comboCount}</strong><span>HIT COMBO · ${snap.p1.comboDamage} DMG</span>`
    } else {
      this.p1Combo.classList.add('hidden')
    }
    if (snap.p2.comboCount >= 2) {
      this.p2Combo.classList.remove('hidden')
      this.p2Combo.innerHTML = `<strong>${snap.p2.comboCount}</strong><span>HIT COMBO · ${snap.p2.comboDamage} DMG</span>`
    } else {
      this.p2Combo.classList.add('hidden')
    }

    let bannerText = ''
    let bannerClass = ''
    if (snap.superFlashFrames > 0) {
      bannerText = 'OVERDRIVE!'
      bannerClass = 'is-super'
    } else if (snap.phase === 'round_intro') {
      bannerText = `ROUND ${snap.round}`
      bannerClass = 'is-round'
    } else if (snap.phase === 'fighting' && snap.timerSeconds >= 59.1 && snap.p1.hp === snap.p1.maxHp && snap.p2.hp === snap.p2.maxHp) {
      bannerText = 'FIGHT!'
      bannerClass = 'is-fight'
    } else if (snap.phase === 'round_over') {
      const last = snap.roundHistory[snap.roundHistory.length - 1]
      bannerText = last?.reason === 'timeout' ? 'TIME OVER' : 'K.O.!'
      bannerClass = 'is-ko'
    }

    if (bannerText !== this.lastBanner) {
      this.lastBanner = bannerText
      if (bannerText) {
        this.banner.textContent = bannerText
        this.banner.className = `banner ${bannerClass}`
      } else {
        this.banner.className = 'banner hidden'
      }
    }

    if (inSettlement) {
      const p1Won = snap.winnerSlot === 'p1'
      this.winnerTitle.textContent = snap.winnerSlot === 'draw'
        ? 'DRAW MATCH'
        : p1Won ? `P1 ${snap.p1.name.toUpperCase()} WINS!` : `P2 ${snap.p2.name.toUpperCase()} WINS!`
      this.winnerTitle.className = p1Won ? 'winner-p1' : 'winner-p2'
      this.finalScore.textContent = `${snap.p1Wins} — ${snap.p2Wins}`
      this.maxComboStat.textContent = `最高连击 ${snap.maxCombo} HIT  ·  命中 ${snap.hitsLanded}  ·  格挡 ${snap.blocksLanded}  ·  必杀 ${snap.supersUsed}`
      const rowsKey = snap.roundHistory.map(r => `${r.round}:${r.winner}:${r.reason}:${r.p1Hp}:${r.p2Hp}`).join('|')
      if (this.roundList.dataset.key !== rowsKey) {
        this.roundList.dataset.key = rowsKey
        this.roundList.innerHTML = ''
        for (const r of snap.roundHistory) {
          const row = document.createElement('div')
          row.className = 'round-row'
          const wText = r.winner === 'p1' ? 'P1 胜' : r.winner === 'p2' ? 'P2 胜' : '平局'
          const reasonText = r.reason === 'ko' ? 'K.O.' : '判定'
          row.innerHTML = `<span>R${r.round}</span><span class="${r.winner === 'p1' ? 'tag-p1' : 'tag-p2'}">${wText} · ${reasonText}</span><span>${(r.durationFrames / 60).toFixed(1)}s</span>`
          this.roundList.appendChild(row)
        }
      }
    }
  }
}
