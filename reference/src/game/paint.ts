import * as THREE from 'three'

export function random(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createDeckTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  const rand = random(15212)

  // Metallic dark slate base with subtle blue-violet undertone.
  const grad = g.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0, '#182038')
  grad.addColorStop(0.5, '#1e2846')
  grad.addColorStop(1, '#141a30')
  g.fillStyle = grad
  g.fillRect(0, 0, 1024, 512)

  // Subtle brushed metal micro-scratches & panel variation.
  for (let i = 0; i < 18; i++) {
    const x = i * 64
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)'
    g.fillRect(x, 0, 62, 512)
  }
  for (let i = 0; i < 520; i++) {
    const x = rand() * 1024
    const y = rand() * 512
    const w = 14 + rand() * 56
    g.fillStyle = `rgba(170,210,255,${(rand() * 0.045).toFixed(3)})`
    g.fillRect(x, y, w, 1)
  }

  // Hexagonal combat grid pattern in center strip.
  g.strokeStyle = 'rgba(0,229,255,0.14)'
  g.lineWidth = 1.5
  const r = 24
  const dx = r * 1.5
  const dy = r * Math.sqrt(3)
  for (let row = 1; row < 10; row++) {
    for (let col = 0; col < 32; col++) {
      const cx = col * dx
      const cy = row * dy + (col % 2 ? dy * 0.5 : 0)
      if (cy < 95 || cy > 415) continue
      g.beginPath()
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k
        const px = cx + Math.cos(a) * r
        const py = cy + Math.sin(a) * r
        if (k === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.closePath()
      g.stroke()
    }
  }

  // Crisp glowing combat lane rails.
  const railGrad = g.createLinearGradient(0, 0, 1024, 0)
  railGrad.addColorStop(0, '#00e5ff')
  railGrad.addColorStop(0.5, '#9d7aff')
  railGrad.addColorStop(1, '#ff2e7e')
  g.fillStyle = railGrad
  g.fillRect(0, 62, 1024, 8)
  g.fillRect(0, 442, 1024, 8)
  g.fillStyle = 'rgba(255,255,255,0.65)'
  g.fillRect(0, 65, 1024, 2)
  g.fillRect(0, 445, 1024, 2)

  // Centerline arena duel ring marker.
  g.save()
  g.translate(512, 256)
  g.strokeStyle = 'rgba(130,220,255,0.45)'
  g.lineWidth = 4
  g.beginPath()
  g.arc(0, 0, 74, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = 'rgba(255,46,126,0.40)'
  g.lineWidth = 2.5
  g.beginPath()
  g.arc(0, 0, 92, 0, Math.PI * 2)
  g.stroke()
  g.restore()

  // Center vertical divider line.
  g.fillStyle = 'rgba(255,255,255,0.32)'
  g.fillRect(510, 70, 4, 372)

  // Distance tick markers along the combat plane.
  for (let i = 1; i < 16; i++) {
    if (i === 8) continue
    const x = i * 64
    g.fillStyle = i < 8 ? 'rgba(0,229,255,0.45)' : 'rgba(255,46,126,0.45)'
    g.fillRect(x - 2, 240, 4, 32)
    g.fillStyle = 'rgba(255,255,255,0.18)'
    g.fillRect(x - 1, 74, 2, 28)
    g.fillRect(x - 1, 410, 2, 28)
  }

  // Industrial hazard chevrons along front & rear edges.
  for (let i = 0; i < 36; i++) {
    const x = i * 32 - 16
    g.fillStyle = i % 2 === 0 ? 'rgba(255,208,64,0.72)' : 'rgba(20,24,38,0.9)'
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + 22, 0)
    g.lineTo(x + 6, 36)
    g.lineTo(x - 16, 36)
    g.closePath()
    g.fill()

    g.beginPath()
    g.moveTo(x, 476)
    g.lineTo(x + 22, 476)
    g.lineTo(x + 6, 512)
    g.lineTo(x - 16, 512)
    g.closePath()
    g.fill()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function createArmorTexture(primaryHex: string, accentHex: string, darkHex: string, seed = 42): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  const rand = random(seed)

  g.fillStyle = primaryHex
  g.fillRect(0, 0, 256, 256)

  // Subtle metallic shading bands.
  const shade = g.createLinearGradient(0, 0, 256, 256)
  shade.addColorStop(0, 'rgba(255,255,255,0.16)')
  shade.addColorStop(0.5, 'rgba(255,255,255,0.0)')
  shade.addColorStop(1, 'rgba(0,0,0,0.22)')
  g.fillStyle = shade
  g.fillRect(0, 0, 256, 256)

  // Armor panel seams.
  g.strokeStyle = darkHex
  g.lineWidth = 4
  g.strokeRect(10, 10, 236, 236)
  g.lineWidth = 2.5
  g.beginPath()
  g.moveTo(10, 92)
  g.lineTo(246, 92)
  g.moveTo(10, 178)
  g.lineTo(246, 178)
  g.moveTo(128, 10)
  g.lineTo(128, 92)
  g.moveTo(72, 92)
  g.lineTo(100, 178)
  g.moveTo(184, 92)
  g.lineTo(156, 178)
  g.stroke()

  // Corner rivets.
  g.fillStyle = 'rgba(255,255,255,0.45)'
  for (const [rx, ry] of [[24, 24], [232, 24], [24, 232], [232, 232], [24, 108], [232, 108]]) {
    g.beginPath()
    g.arc(rx, ry, 3, 0, Math.PI * 2)
    g.fill()
  }

  // Glowing accent trim stripe & vents.
  g.fillStyle = accentHex
  g.fillRect(28, 188, 92, 10)
  g.fillRect(198, 22, 30, 8)
  g.fillStyle = darkHex
  for (let i = 0; i < 4; i++) {
    g.fillRect(156, 190 + i * 9, 60, 4)
  }

  // Light weathering specks.
  for (let i = 0; i < 90; i++) {
    g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.10)'
    g.fillRect(rand() * 256, rand() * 256, 2 + rand() * 5, 1 + rand() * 2)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createBillboardTexture(title: string, subtitle: string, neonHex: string, seed = 77): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d')!
  const rand = random(seed)

  const bg = g.createLinearGradient(0, 0, 512, 256)
  bg.addColorStop(0, '#0c1229')
  bg.addColorStop(1, '#1d1038')
  g.fillStyle = bg
  g.fillRect(0, 0, 512, 256)

  // Horizontal scanlines.
  g.fillStyle = 'rgba(255,255,255,0.04)'
  for (let y = 0; y < 256; y += 6) g.fillRect(0, y, 512, 2)

  // Outer glowing border.
  g.strokeStyle = neonHex
  g.lineWidth = 8
  g.strokeRect(10, 10, 492, 236)
  g.strokeStyle = 'rgba(255,255,255,0.4)'
  g.lineWidth = 2
  g.strokeRect(22, 22, 468, 212)

  // Animated-style equalizer bars.
  g.fillStyle = neonHex
  for (let i = 0; i < 20; i++) {
    const h = 16 + rand() * 48
    g.globalAlpha = 0.25 + rand() * 0.45
    g.fillRect(36 + i * 22, 214 - h, 14, h)
  }
  g.globalAlpha = 1

  g.fillStyle = '#ffffff'
  g.font = 'bold 54px system-ui, -apple-system, Segoe UI, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.shadowColor = neonHex
  g.shadowBlur = 18
  g.fillText(title, 256, 104)

  g.shadowBlur = 0
  g.fillStyle = neonHex
  g.font = 'bold 24px system-ui, -apple-system, Segoe UI, sans-serif'
  g.fillText(subtitle, 256, 152)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createSkylineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 1024
  const g = c.getContext('2d')!
  const rand = random(9901)

  // Rich twilight cyber-city sky with high luminance contrast.
  const sky = g.createLinearGradient(0, 0, 0, 1024)
  sky.addColorStop(0.0, '#0f163b')
  sky.addColorStop(0.28, '#231b5e')
  sky.addColorStop(0.55, '#5b2278')
  sky.addColorStop(0.74, '#b8327e')
  sky.addColorStop(0.84, '#ff738f')
  sky.addColorStop(0.92, '#2d1c4d')
  sky.addColorStop(1.0, '#11142d')
  g.fillStyle = sky
  g.fillRect(0, 0, 2048, 1024)

  // Twinkling starfield in upper sky.
  for (let i = 0; i < 240; i++) {
    const x = rand() * 2048
    const y = rand() * 440
    const s = rand() > 0.85 ? 2.5 : 1.4
    g.fillStyle = `rgba(225,240,255,${(0.35 + rand() * 0.65).toFixed(2)})`
    g.fillRect(x, y, s, s)
  }

  // Luminous cyber-sun / orbital ring centered behind the duel.
  const sunX = 1024
  const sunY = 560
  const sunHalo = g.createRadialGradient(sunX, sunY, 30, sunX, sunY, 380)
  sunHalo.addColorStop(0, 'rgba(255,242,185,0.95)')
  sunHalo.addColorStop(0.28, 'rgba(255,140,110,0.65)')
  sunHalo.addColorStop(0.65, 'rgba(255,46,126,0.22)')
  sunHalo.addColorStop(1, 'rgba(91,34,120,0)')
  g.fillStyle = sunHalo
  g.beginPath()
  g.arc(sunX, sunY, 380, 0, Math.PI * 2)
  g.fill()

  const sunGrad = g.createLinearGradient(sunX, sunY - 170, sunX, sunY + 170)
  sunGrad.addColorStop(0, '#fff7c2')
  sunGrad.addColorStop(0.45, '#ffbe4f')
  sunGrad.addColorStop(0.85, '#ff3f8e')
  sunGrad.addColorStop(1, '#c7267f')
  g.save()
  g.beginPath()
  g.arc(sunX, sunY, 165, 0, Math.PI * 2)
  g.clip()
  g.fillStyle = sunGrad
  g.fillRect(sunX - 170, sunY - 170, 340, 340)
  // Retro slice cutouts across lower half of sun.
  g.fillStyle = '#5b2278'
  for (let i = 0; i < 6; i++) {
    const sy = sunY + 26 + i * 24
    g.fillRect(sunX - 175, sy, 350, 4 + i * 2.2)
  }
  g.restore()

  // Far megacity skyline silhouette layer.
  for (let x = 0; x < 2048; ) {
    const w = 36 + rand() * 78
    const distFromCenter = Math.abs(x + w * 0.5 - 1024)
    const centerDip = distFromCenter < 280 ? 0.56 : 1.0
    const h = (120 + rand() * 260) * centerDip
    const y = 760 - h
    g.fillStyle = '#251a4c'
    g.fillRect(x, y, w - 4, h + 160)
    // Glowing spire beacon.
    if (rand() > 0.65) {
      g.fillStyle = rand() > 0.5 ? '#00e5ff' : '#ff2e7e'
      g.fillRect(x + w * 0.5 - 1.5, y - 34, 3, 34)
    }
    x += w
  }

  // Near detailed skyscraper layer with neon window grids & signage trims.
  for (let x = 0; x < 2048; ) {
    const w = 44 + rand() * 96
    const distFromCenter = Math.abs(x + w * 0.5 - 1024)
    const centerDip = distFromCenter < 240 ? 0.45 : distFromCenter < 480 ? 0.72 : 1.0
    const h = (150 + rand() * 290) * centerDip
    const y = 820 - h
    g.fillStyle = '#151230'
    g.fillRect(x, y, w - 6, h + 210)
    // Neon roof rim.
    const rim = rand() > 0.5 ? '#00e5ff' : '#ff2e7e'
    g.fillStyle = rim
    g.globalAlpha = 0.85
    g.fillRect(x, y, w - 6, 4)
    g.globalAlpha = 1

    // Lit windows.
    const cols = Math.floor((w - 20) / 14)
    const rows = Math.floor(h / 18)
    for (let r = 1; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        if (rand() < 0.34) {
          g.fillStyle = rand() > 0.72 ? '#ff69b4' : rand() > 0.3 ? '#6ef3ff' : '#ffd873'
          g.globalAlpha = 0.38 + rand() * 0.55
          g.fillRect(x + 9 + col * 14, y + 12 + r * 18, 7, 9)
        }
      }
    }
    g.globalAlpha = 1
    x += w
  }

  // Glowing horizon atmospheric fog band.
  const mist = g.createLinearGradient(0, 740, 0, 960)
  mist.addColorStop(0, 'rgba(0,229,255,0.0)')
  mist.addColorStop(0.5, 'rgba(130,68,255,0.28)')
  mist.addColorStop(1, 'rgba(17,20,45,0.92)')
  g.fillStyle = mist
  g.fillRect(0, 740, 2048, 220)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createGlowTexture(colorHex = '#ffffff'): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.28, colorHex)
  grad.addColorStop(0.68, `${colorHex}55`)
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
