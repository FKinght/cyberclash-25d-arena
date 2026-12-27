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

  // Deep machined titanium base with subtle cool-violet center reflection.
  const grad = g.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0, '#12182e')
  grad.addColorStop(0.45, '#1b2544')
  grad.addColorStop(0.55, '#202b4d')
  grad.addColorStop(1, '#101629')
  g.fillStyle = grad
  g.fillRect(0, 0, 1024, 512)

  // Armor deck plates & brushed metal grain.
  for (let i = 0; i < 16; i++) {
    const x = i * 64
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.10)'
    g.fillRect(x, 0, 62, 512)
    g.fillStyle = 'rgba(0,0,0,0.28)'
    g.fillRect(x + 62, 0, 2, 512)
  }
  for (let i = 0; i < 640; i++) {
    const x = rand() * 1024
    const y = rand() * 512
    const w = 16 + rand() * 68
    g.fillStyle = `rgba(180,220,255,${(rand() * 0.04).toFixed(3)})`
    g.fillRect(x, y, w, 1)
  }

  // Crisp hexagonal tactical floor grid.
  g.strokeStyle = 'rgba(0,229,255,0.16)'
  g.lineWidth = 1.6
  const r = 24
  const dx = r * 1.5
  const dy = r * Math.sqrt(3)
  for (let row = 1; row < 10; row++) {
    for (let col = 0; col < 32; col++) {
      const cx = col * dx
      const cy = row * dy + (col % 2 ? dy * 0.5 : 0)
      if (cy < 86 || cy > 426) continue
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

  // Glowing combat lane rails.
  const railGrad = g.createLinearGradient(0, 0, 1024, 0)
  railGrad.addColorStop(0, '#00e5ff')
  railGrad.addColorStop(0.5, '#9d7aff')
  railGrad.addColorStop(1, '#ff2e7e')
  g.fillStyle = railGrad
  g.fillRect(0, 56, 1024, 7)
  g.fillRect(0, 449, 1024, 7)
  g.fillStyle = 'rgba(255,255,255,0.72)'
  g.fillRect(0, 58, 1024, 2)
  g.fillRect(0, 451, 1024, 2)

  // Center arena duel circle & tick lines.
  g.save()
  g.translate(512, 256)
  g.strokeStyle = 'rgba(0,229,255,0.48)'
  g.lineWidth = 4
  g.beginPath()
  g.arc(0, 0, 72, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = 'rgba(255,46,126,0.42)'
  g.lineWidth = 2.5
  g.beginPath()
  g.arc(0, 0, 92, 0, Math.PI * 2)
  g.stroke()
  g.restore()

  g.fillStyle = 'rgba(255,255,255,0.34)'
  g.fillRect(510, 64, 4, 384)

  for (let i = 1; i < 16; i++) {
    if (i === 8) continue
    const x = i * 64
    g.fillStyle = i < 8 ? 'rgba(0,229,255,0.48)' : 'rgba(255,46,126,0.48)'
    g.fillRect(x - 2, 240, 4, 32)
  }

  // Industrial front/rear hazard chevron trim.
  for (let i = 0; i < 36; i++) {
    const x = i * 32 - 16
    g.fillStyle = i % 2 === 0 ? 'rgba(255,208,64,0.72)' : 'rgba(16,20,34,0.92)'
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + 22, 0)
    g.lineTo(x + 6, 30)
    g.lineTo(x - 16, 30)
    g.closePath()
    g.fill()

    g.beginPath()
    g.moveTo(x, 482)
    g.lineTo(x + 22, 482)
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

  // Rich metallic anisotropic sheen gradient.
  const shade = g.createLinearGradient(0, 0, 256, 256)
  shade.addColorStop(0, 'rgba(255,255,255,0.22)')
  shade.addColorStop(0.32, 'rgba(255,255,255,0.05)')
  shade.addColorStop(0.66, 'rgba(0,0,0,0.08)')
  shade.addColorStop(1, 'rgba(0,0,0,0.28)')
  g.fillStyle = shade
  g.fillRect(0, 0, 256, 256)

  // Crisp beveled highlight edge + dark panel seam.
  g.strokeStyle = 'rgba(255,255,255,0.28)'
  g.lineWidth = 3
  g.strokeRect(14, 14, 228, 228)

  g.strokeStyle = darkHex
  g.lineWidth = 3.5
  g.strokeRect(10, 10, 236, 236)
  g.lineWidth = 2.2
  g.beginPath()
  g.moveTo(10, 88)
  g.lineTo(246, 88)
  g.moveTo(10, 174)
  g.lineTo(246, 174)
  g.moveTo(128, 10)
  g.lineTo(128, 88)
  g.moveTo(64, 88)
  g.lineTo(94, 174)
  g.moveTo(192, 88)
  g.lineTo(162, 174)
  g.stroke()

  // Recessed micro-rivets.
  g.fillStyle = 'rgba(255,255,255,0.52)'
  for (const [rx, ry] of [[24, 24], [232, 24], [24, 232], [232, 232], [24, 104], [232, 104]]) {
    g.beginPath()
    g.arc(rx, ry, 2.8, 0, Math.PI * 2)
    g.fill()
  }

  // Subtle industrial caution band & vents.
  g.fillStyle = accentHex
  g.fillRect(28, 186, 82, 9)
  g.fillRect(194, 22, 34, 7)
  g.fillStyle = 'rgba(255,255,255,0.34)'
  g.fillRect(28, 199, 44, 3)

  g.fillStyle = darkHex
  for (let i = 0; i < 4; i++) {
    g.fillRect(154, 188 + i * 9, 64, 4)
  }

  // Brushed weathering scratches.
  for (let i = 0; i < 110; i++) {
    g.fillStyle = rand() > 0.45 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)'
    g.fillRect(rand() * 256, rand() * 256, 2 + rand() * 10, 1)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createTowerTexture(accentHex: string, seed = 31): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const g = c.getContext('2d')!
  const rand = random(seed)

  const bg = g.createLinearGradient(0, 0, 0, 512)
  bg.addColorStop(0, '#141838')
  bg.addColorStop(0.55, '#19153f')
  bg.addColorStop(1, '#101228')
  g.fillStyle = bg
  g.fillRect(0, 0, 256, 512)

  // Architectural floor dividers.
  g.fillStyle = 'rgba(255,255,255,0.04)'
  for (let y = 0; y < 512; y += 32) {
    g.fillRect(0, y, 256, 2)
  }

  // Vertical neon accent edge strip.
  g.fillStyle = accentHex
  g.globalAlpha = 0.72
  g.fillRect(8, 0, 5, 512)
  g.fillRect(243, 0, 5, 512)
  g.globalAlpha = 1

  // Glowing cyber office window grid.
  for (let row = 1; row < 28; row++) {
    for (let col = 0; col < 9; col++) {
      if (rand() < 0.42) {
        const pick = rand()
        g.fillStyle = pick > 0.74 ? '#ff7ac2' : pick > 0.34 ? '#72f2ff' : '#ffe08a'
        g.globalAlpha = 0.35 + rand() * 0.55
        g.fillRect(26 + col * 23, 12 + row * 17, 13, 9)
      }
    }
  }
  g.globalAlpha = 1

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createApronBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const g = c.getContext('2d')!

  const bg = g.createLinearGradient(0, 0, 1024, 0)
  bg.addColorStop(0, '#0a1228')
  bg.addColorStop(0.5, '#19143a')
  bg.addColorStop(1, '#0a1228')
  g.fillStyle = bg
  g.fillRect(0, 0, 1024, 128)

  const line = g.createLinearGradient(0, 0, 1024, 0)
  line.addColorStop(0, '#00e5ff')
  line.addColorStop(0.5, '#a77dff')
  line.addColorStop(1, '#ff2e7e')
  g.fillStyle = line
  g.fillRect(0, 4, 1024, 5)
  g.fillRect(0, 119, 1024, 5)

  g.fillStyle = 'rgba(255,255,255,0.88)'
  g.font = 'bold 42px system-ui, -apple-system, Segoe UI, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('CYBERCLASH // ARENA 07  ·  60HZ LOCKED', 512, 66)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62)
  grad.addColorStop(0, 'rgba(4, 6, 18, 0.72)')
  grad.addColorStop(0.45, 'rgba(4, 6, 18, 0.36)')
  grad.addColorStop(0.78, 'rgba(4, 6, 18, 0.08)')
  grad.addColorStop(1, 'rgba(4, 6, 18, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export function createSkylineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 1024
  const g = c.getContext('2d')!
  const rand = random(9901)

  // Clean deep twilight sky behind top HUD for ultra-high bar contrast.
  const sky = g.createLinearGradient(0, 0, 0, 1024)
  sky.addColorStop(0.0, '#0c1232')
  sky.addColorStop(0.24, '#1a184c')
  sky.addColorStop(0.50, '#461e6b')
  sky.addColorStop(0.70, '#a02e79')
  sky.addColorStop(0.82, '#ef6588')
  sky.addColorStop(0.92, '#281948')
  sky.addColorStop(1.0, '#10132a')
  g.fillStyle = sky
  g.fillRect(0, 0, 2048, 1024)

  // Crisp subtle starfield in upper sky.
  for (let i = 0; i < 220; i++) {
    const x = rand() * 2048
    const y = rand() * 420
    const s = rand() > 0.86 ? 2.4 : 1.3
    g.fillStyle = `rgba(225,240,255,${(0.32 + rand() * 0.62).toFixed(2)})`
    g.fillRect(x, y, s, s)
  }

  // Iconic twilight synthwave sun behind center horizon.
  const sunX = 1024
  const sunY = 580
  const sunHalo = g.createRadialGradient(sunX, sunY, 32, sunX, sunY, 360)
  sunHalo.addColorStop(0, 'rgba(255,240,185,0.92)')
  sunHalo.addColorStop(0.3, 'rgba(255,135,105,0.58)')
  sunHalo.addColorStop(0.65, 'rgba(255,46,126,0.20)')
  sunHalo.addColorStop(1, 'rgba(70,30,107,0)')
  g.fillStyle = sunHalo
  g.beginPath()
  g.arc(sunX, sunY, 360, 0, Math.PI * 2)
  g.fill()

  const sunGrad = g.createLinearGradient(sunX, sunY - 155, sunX, sunY + 155)
  sunGrad.addColorStop(0, '#fff7c8')
  sunGrad.addColorStop(0.45, '#ffc057')
  sunGrad.addColorStop(0.86, '#ff4590')
  sunGrad.addColorStop(1, '#c5287c')
  g.save()
  g.beginPath()
  g.arc(sunX, sunY, 155, 0, Math.PI * 2)
  g.clip()
  g.fillStyle = sunGrad
  g.fillRect(sunX - 165, sunY - 165, 330, 330)
  g.fillStyle = '#461e6b'
  for (let i = 0; i < 6; i++) {
    const sy = sunY + 24 + i * 22
    g.fillRect(sunX - 170, sy, 340, 3.5 + i * 2.0)
  }
  g.restore()

  // Soft horizon atmospheric mist band.
  const mist = g.createLinearGradient(0, 720, 0, 960)
  mist.addColorStop(0, 'rgba(0,229,255,0.0)')
  mist.addColorStop(0.5, 'rgba(130,68,255,0.26)')
  mist.addColorStop(1, 'rgba(16,19,42,0.92)')
  g.fillStyle = mist
  g.fillRect(0, 720, 2048, 240)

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
  grad.addColorStop(0.68, `${colorHex}44`)
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createDeckRoughnessTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  // Base satin dark metallic panels (subtle neon reflections without harsh center glare).
  g.fillStyle = '#4e4e4e'
  g.fillRect(0, 0, 1024, 512)
  // Alternating satin panels for subtle visual depth.
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 === 0 ? '#464646' : '#5c5c5c'
    g.fillRect(i * 64 + 2, 34, 60, 444)
    // Matte panel seams.
    g.fillStyle = '#b4b4b4'
    g.fillRect(i * 64, 0, 2, 512)
  }
  // Matte hazard stripe edges.
  g.fillStyle = '#b8b8b8'
  g.fillRect(0, 0, 1024, 34)
  g.fillRect(0, 478, 1024, 34)
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 4
  return tex
}

export function createHexShieldTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 256, 256)

  // Soft translucent cyan energy core.
  const core = g.createRadialGradient(128, 128, 12, 128, 128, 122)
  core.addColorStop(0, 'rgba(130, 250, 255, 0.34)')
  core.addColorStop(0.55, 'rgba(0, 229, 255, 0.22)')
  core.addColorStop(0.88, 'rgba(0, 190, 255, 0.08)')
  core.addColorStop(1, 'rgba(0, 190, 255, 0)')
  g.fillStyle = core
  g.fillRect(0, 0, 256, 256)

  // Crisp glowing hexagonal honeycomb lattice masked smoothly inside radial boundary.
  g.save()
  g.beginPath()
  g.arc(128, 128, 114, 0, Math.PI * 2)
  g.clip()
  g.strokeStyle = 'rgba(160, 255, 255, 0.85)'
  g.lineWidth = 2.0
  const r = 18
  const dx = r * 1.5
  const dy = r * Math.sqrt(3)
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 14; col++) {
      const cx = col * dx
      const cy = row * dy + (col % 2 ? dy * 0.5 : 0)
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
  g.restore()

  // Bright crisp outer energy rim.
  g.strokeStyle = 'rgba(195, 255, 255, 0.92)'
  g.lineWidth = 4
  g.beginPath()
  g.arc(128, 128, 112, 0, Math.PI * 2)
  g.stroke()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createSlashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 256, 128)

  // Swept horizontal luminance taper (bright leading tip fading cleanly into feathered tail).
  for (let x = 0; x < 256; x++) {
    const u = x / 255
    const alpha = Math.pow(u, 1.5) * Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.5)
    const widthScale = Math.pow(Math.sin(u * Math.PI * 0.92), 0.75)
    const halfH = 6 + widthScale * 48
    const cy = 64
    const grad = g.createLinearGradient(0, cy - halfH, 0, cy + halfH)
    grad.addColorStop(0, `rgba(255,255,255,0)`)
    grad.addColorStop(0.55, `rgba(255,255,255,${(alpha * 0.35).toFixed(3)})`)
    grad.addColorStop(0.84, `rgba(255,255,255,${(alpha * 0.95).toFixed(3)})`)
    grad.addColorStop(1, `rgba(255,255,255,0)`)
    g.fillStyle = grad
    g.fillRect(x, cy - halfH, 1.5, halfH * 2)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createCircuitRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 256, 256)
  g.translate(128, 128)

  g.strokeStyle = 'rgba(255,255,255,0.92)'
  g.lineWidth = 4
  g.beginPath()
  g.arc(0, 0, 114, 0, Math.PI * 2)
  g.stroke()

  g.lineWidth = 2.5
  g.setLineDash([16, 10])
  g.beginPath()
  g.arc(0, 0, 94, 0, Math.PI * 2)
  g.stroke()
  g.setLineDash([])

  // Inner hexagon geometric cyber sigil.
  g.lineWidth = 3
  g.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i
    const px = Math.cos(a) * 80
    const py = Math.sin(a) * 80
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  }
  g.closePath()
  g.stroke()

  // Radial tick spokes.
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI / 6) * i
    g.beginPath()
    g.moveTo(Math.cos(a) * 96, Math.sin(a) * 96)
    g.lineTo(Math.cos(a) * 112, Math.sin(a) * 112)
    g.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
