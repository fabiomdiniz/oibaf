import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Rotate3d } from 'lucide-react'
import { playMechClick } from '../lib/mechSfx'

export type WalkmanTransport =
  | 'idle'
  | 'recording'
  | 'playing-forward'
  | 'playing-reverse'
  | 'ejecting'

export type WalkmanActionEvent = 'flip' | 'eject-swap' | 'hotline' | 'win' | 'miss' | null

interface WalkmanDeck3DProps {
  transport: WalkmanTransport
  side: 'A' | 'B'
  /** 0..1 playback/recording progress */
  progress: number
  /** 0..1 live microphone / audio level for reactive LEDs & chassis bounce */
  vuLevel?: number
  sideATitle: string
  sideASubtitle: string
  sideAAccent?: string
  sideBTitle?: string
  sideBSubtitle?: string
  sideBAccent?: string
  /** Triggered choreography events (flip, eject-swap, hotline, win, miss) */
  actionEvent?: WalkmanActionEvent
  actionNonce?: number
  onManualFlip?: () => void
  interactive?: boolean
  heightClass?: string
}

function drawFaceplateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 1024
  const ctx = c.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(c)

  // Vertically brushed silver aluminum base
  const grad = ctx.createLinearGradient(0, 0, 0, c.height)
  grad.addColorStop(0, '#E6EBF2')
  grad.addColorStop(0.5, '#CFD7E2')
  grad.addColorStop(1, '#B5C0CE')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, c.width, c.height)

  // Fine vertical brushed-metal grain lines
  for (let x = 0; x < c.width; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(20,30,48,0.045)'
    ctx.fillRect(x, 0, 1, c.height)
  }

  // Subtle horizontal accent rule
  ctx.fillStyle = '#1F4E8C'
  ctx.fillRect(36, 152, c.width - 72, 10)
  ctx.fillStyle = '#F25C22'
  ctx.fillRect(36, 168, c.width - 72, 5)

  // Crisp silk-screened hardware branding
  ctx.fillStyle = '#142540'
  ctx.font = '700 84px "Chakra Petch", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('OIBAF', 38, 120)

  ctx.fillStyle = '#475569'
  ctx.font = '700 26px "JetBrains Mono", monospace'
  ctx.fillText('STEREO', 38, 224)

  // Lower right technical calibration scale
  ctx.strokeStyle = 'rgba(20,37,64,0.35)'
  ctx.lineWidth = 3
  for (let y = 520; y <= 840; y += 32) {
    const len = y % 64 === 0 ? 44 : 24
    ctx.beginPath()
    ctx.moveTo(c.width - 42 - len, y)
    ctx.lineTo(c.width - 42, y)
    ctx.stroke()
  }

  ctx.fillStyle = '#334155'
  ctx.font = '700 24px "JetBrains Mono", monospace'
  ctx.fillText('VOL', 38, 540)
  ctx.fillText('HOT LINE', 38, 910)

  ctx.fillStyle = '#F25C22'
  ctx.fillRect(38, 926, 118, 8)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function drawCassetteLabelTexture(
  side: 'A' | 'B',
  title: string,
  subtitle: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)

  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const padX = 52
  const padY = 42
  const w = canvas.width - padX * 2
  const h = 428
  const r = 24

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(padX, padY, w, h, r)
  ctx.clip()

  ctx.fillStyle = '#F5EFE0'
  ctx.fillRect(padX, padY, w, h)

  // Classic top color stripes
  ctx.fillStyle = accentColor
  ctx.fillRect(padX, padY, w, 92)
  ctx.fillStyle = '#182235'
  ctx.fillRect(padX, padY + 92, w, 12)
  ctx.fillStyle = '#F25C22'
  ctx.fillRect(padX, padY + 104, w, 8)

  // Ruled lines
  ctx.strokeStyle = 'rgba(28, 43, 75, 0.22)'
  ctx.lineWidth = 2
  for (let y = padY + 155; y <= padY + 225; y += 36) {
    ctx.beginPath()
    ctx.moveTo(padX + 128, y)
    ctx.lineTo(padX + w - 34, y)
    ctx.stroke()
  }

  // Side A / B badge
  ctx.fillStyle = '#162032'
  ctx.beginPath()
  ctx.roundRect(padX + 28, padY + 126, 78, 78, 10)
  ctx.fill()
  ctx.fillStyle = '#F5EFE0'
  ctx.font = 'bold 56px "Chakra Petch", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(side, padX + 67, padY + 167)

  ctx.fillStyle = '#FAF7F0'
  ctx.font = 'bold 38px "Chakra Petch", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('OIBAF • K7-90', padX + 30, padY + 52)

  // Handwritten label (large & legible on both mobile and desktop)
  ctx.fillStyle = '#162442'
  const clippedTitle = title.length > 22 ? `${title.slice(0, 21)}…` : title
  const titleFontPx = clippedTitle.length > 15 ? 54 : 64
  ctx.font = `700 ${titleFontPx}px "Caveat", cursive, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(clippedTitle || `Side ${side}`, padX + 130, padY + 166)

  ctx.fillStyle = '#334155'
  ctx.font = '700 26px "JetBrains Mono", monospace'
  ctx.fillText(subtitle.toUpperCase(), padX + 130, padY + 212)

  // Transparent center cutout window revealing real 3D hubs
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.roundRect(padX + 148, padY + 236, w - 296, 152, 20)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'

  ctx.strokeStyle = '#182235'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.roundRect(padX + 148, padY + 236, w - 296, 152, 20)
  ctx.stroke()

  ctx.fillStyle = '#182235'
  ctx.font = '700 18px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText('100      50      0', padX + w / 2, padY + 412)

  ctx.restore()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function buildSprocketHub(): THREE.Group {
  const hub = new THREE.Group()

  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xf7f4ec,
    roughness: 0.34,
    metalness: 0.08,
  })
  const darkInnerMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.9,
  })

  const ringGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.345, 28)
  ringGeo.rotateX(Math.PI / 2)
  hub.add(new THREE.Mesh(ringGeo, hubMat))

  const holeGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.355, 22)
  holeGeo.rotateX(Math.PI / 2)
  hub.add(new THREE.Mesh(holeGeo, darkInnerMat))

  const toothGeo = new THREE.BoxGeometry(0.05, 0.085, 0.36)
  const spokeGeo = new THREE.BoxGeometry(0.032, 0.19, 0.35)
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xcbd2dc, roughness: 0.45 })

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2
    const tooth = new THREE.Mesh(toothGeo, hubMat)
    tooth.position.set(Math.cos(angle) * 0.12, Math.sin(angle) * 0.12, 0)
    tooth.rotation.z = angle + Math.PI / 2
    hub.add(tooth)

    const spoke = new THREE.Mesh(spokeGeo, spokeMat)
    spoke.position.set(Math.cos(angle) * 0.195, Math.sin(angle) * 0.195, 0)
    spoke.rotation.z = angle + Math.PI / 2
    hub.add(spoke)
  }

  return hub
}

/**
 * Full Interactive 3D Sony Walkman TPS-L2 in Three.js!
 * Shows the ENTIRE Walkman chassis, brushed silver faceplate, 5 physical top-edge transport buttons
 * that depress live, side volume sliders, glowing LEDs, hinged transparent cassette door that
 * swings open in 3D, and a 3D K7 cassette that physically ejects and flips mid-air between Side A & B.
 */
export function WalkmanDeck3D({
  transport,
  side,
  progress,
  vuLevel = 0,
  sideATitle,
  sideASubtitle,
  sideAAccent = '#1F4E8C',
  sideBTitle = 'Side B • Mimic',
  sideBSubtitle = 'OIBAF • K7-90',
  sideBAccent = '#F25C22',
  actionEvent = null,
  actionNonce = 0,
  onManualFlip,
  interactive = true,
  heightClass = 'h-[clamp(195px,29dvh,250px)] sm:h-64 lg:h-[400px]',
}: WalkmanDeck3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [funBadge, setFunBadge] = useState<string | null>(null)
  const badgeTimerRef = useRef<number | null>(null)

  const flashFunBadge = (label: string) => {
    setFunBadge(label)
    if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current)
    badgeTimerRef.current = window.setTimeout(() => {
      setFunBadge(null)
      badgeTimerRef.current = null
    }, 1150)
  }

  const stateRef = useRef({
    transport,
    side,
    progress,
    vuLevel,
    prevSide: side,
    // Choreography timers
    flipAnimT: -1, // 0..1.35s full door-open -> eject -> 180 flip -> reinsert -> door-close
    flipStartY: side === 'A' ? 0 : Math.PI,
    flipEndY: side === 'A' ? 0 : Math.PI,
    swapAnimT: -1,
    hotlineT: -1,
    winT: -1,
    missT: -1,
    // Fun click-triggered interactive toy timers
    funRecT: -1,
    funPlayT: -1,
    funRevT: -1,
    funBoogieT: -1,
    funPeekT: -1,
    funMascotT: -1,
    volNotch: 1, // 0..3 manual clickable volume slider notch
    volFlashT: -1,
    chassisTapIdx: 0,
    // Pointer orbit & tap detection
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    downTime: 0,
    orbitX: 0,
    orbitY: 0,
    hoverX: 0,
    hoverY: 0,
  })

  const labelMatARef = useRef<THREE.MeshStandardMaterial | null>(null)
  const labelMatBRef = useRef<THREE.MeshStandardMaterial | null>(null)

  // Trigger dramatic 3D door-open + cassette flip whenever `side` changes!
  useEffect(() => {
    const st = stateRef.current
    st.transport = transport
    st.progress = progress
    st.vuLevel = vuLevel

    if (st.prevSide !== side) {
      st.prevSide = side
      st.side = side
      st.flipStartY = side === 'B' ? 0 : Math.PI
      st.flipEndY = side === 'B' ? Math.PI : Math.PI * 2
      st.flipAnimT = 0
    }
  }, [transport, side, progress, vuLevel])

  // Trigger explicit choreography events (hotline idea, eject-swap, win, miss, manual flip)
  useEffect(() => {
    if (!actionEvent || actionNonce === 0) return
    const st = stateRef.current
    if (actionEvent === 'flip') {
      st.flipStartY = st.side === 'A' ? 0 : Math.PI
      st.flipEndY = st.flipStartY + Math.PI * 2
      st.flipAnimT = 0
    } else if (actionEvent === 'eject-swap') {
      st.swapAnimT = 0
    } else if (actionEvent === 'hotline') {
      st.hotlineT = 0
    } else if (actionEvent === 'win') {
      st.winT = 0
    } else if (actionEvent === 'miss') {
      st.missT = 0
    }
  }, [actionEvent, actionNonce])

  // Live canvas label updates for BOTH sides synchronously before paint (guarantees Side A redacts BEFORE frame 0 of flip!)
  useLayoutEffect(() => {
    if (labelMatARef.current) {
      const old = labelMatARef.current.map
      labelMatARef.current.map = drawCassetteLabelTexture(
        'A',
        sideATitle,
        sideASubtitle,
        sideAAccent,
      )
      labelMatARef.current.needsUpdate = true
      old?.dispose()
    }
  }, [sideATitle, sideASubtitle, sideAAccent])

  useLayoutEffect(() => {
    if (labelMatBRef.current) {
      const old = labelMatBRef.current.map
      labelMatBRef.current.map = drawCassetteLabelTexture(
        'B',
        sideBTitle,
        sideBSubtitle,
        sideBAccent,
      )
      labelMatBRef.current.needsUpdate = true
      old?.dispose()
    }
  }, [sideBTitle, sideBSubtitle, sideBAccent])

  useEffect(() => {
    const host = containerRef.current
    if (!host) return

    let width = host.clientWidth || 380
    let height = host.clientHeight || 240

    const getIdealCamZ = (aspect: number) => {
      // Frame the 6.2×4.2 Walkman tightly (~84% fill) while keeping top buttons clear of HUD pills
      const fovRad = (34 * Math.PI) / 180
      const halfTanY = Math.tan(fovRad / 2)
      const halfTanX = halfTanY * Math.max(0.72, aspect)
      const fitHeightZ = 2.38 / halfTanY
      const fitWidthZ = 3.28 / halfTanX
      return Math.max(6.8, fitHeightZ, fitWidthZ)
    }

    const scene = new THREE.Scene()
    const initialAspect = width / height
    const camera = new THREE.PerspectiveCamera(34, initialAspect, 0.1, 60)
    let baseCamZ = getIdealCamZ(initialAspect)
    camera.position.set(0.35, 0.48, baseCamZ)
    camera.lookAt(0, 0.18, 0)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    host.appendChild(renderer.domElement)

    // Studio 3-point + dynamic LED lights
    scene.add(new THREE.AmbientLight(0xdce8ff, 0.95))

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65)
    keyLight.position.set(4.5, 6.5, 7.2)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x63a6ff, 1.1)
    rimLight.position.set(-5.5, 1.5, 3.5)
    scene.add(rimLight)

    const warmFill = new THREE.DirectionalLight(0xffb477, 0.45)
    warmFill.position.set(2.5, -4.0, 4.5)
    scene.add(warmFill)

    const statusGlow = new THREE.PointLight(0xff4422, 0, 8)
    statusGlow.position.set(1.6, 1.2, 2.5)
    scene.add(statusGlow)

    // =========================================================
    // COMPLETE 3D SONY WALKMAN TPS-L2 RIG
    // =========================================================
    const walkmanRoot = new THREE.Group()
    scene.add(walkmanRoot)

    // Metallic Cobalt Blue main Walkman body
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: 0x1e4d8c,
      roughness: 0.34,
      metalness: 0.52,
    })
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x141923,
      roughness: 0.46,
      metalness: 0.4,
    })
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1eb,
      roughness: 0.24,
      metalness: 0.85,
    })
    const brushedFaceMat = new THREE.MeshStandardMaterial({
      map: drawFaceplateTexture(),
      roughness: 0.32,
      metalness: 0.58,
    })

    const tagHit = (obj: THREE.Object3D, hitPart: string) => {
      obj.userData.hitPart = hitPart
      obj.traverse((child) => {
        child.userData.hitPart = hitPart
      })
    }

    // Main Walkman back chassis (wide horizontal cassette-bay layout so whole Walkman fills mobile cleanly!)
    // Dimensions: width 5.9, height 3.45, depth 1.05
    const bodyBack = new THREE.Mesh(new THREE.BoxGeometry(5.85, 3.4, 0.72), cobaltMat)
    bodyBack.position.set(0, 0, -0.22)
    tagHit(bodyBack, 'chassis')
    walkmanRoot.add(bodyBack)

    // Outer silver trim bezel frame
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.92, 0.14, 0.92), chromeMat)
    topRail.position.set(0, 1.71, -0.1)
    tagHit(topRail, 'chassis')
    walkmanRoot.add(topRail)

    const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(5.92, 0.14, 0.92), chromeMat)
    bottomRail.position.set(0, -1.71, -0.1)
    tagHit(bottomRail, 'chassis')
    walkmanRoot.add(bottomRail)

    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.45, 0.92), cobaltMat)
    leftRail.position.set(-2.9, 0, -0.1)
    tagHit(leftRail, 'chassis')
    walkmanRoot.add(leftRail)

    // Right-hand Brushed Silver Aluminum Faceplate strip (signature two-tone split!)
    const rightFace = new THREE.Mesh(new THREE.BoxGeometry(1.56, 3.32, 0.42), brushedFaceMat)
    rightFace.position.set(2.14, 0, 0.22)
    tagHit(rightFace, 'chassis')
    walkmanRoot.add(rightFace)

    // Die-cut vinyl mascot sticker stuck onto the brushed aluminum faceplate!
    const stickerCanvas = document.createElement('canvas')
    stickerCanvas.width = 512
    stickerCanvas.height = 512
    const stickerTex = new THREE.CanvasTexture(stickerCanvas)
    stickerTex.colorSpace = THREE.SRGBColorSpace
    stickerTex.anisotropy = 4

    const mascotStickerMat = new THREE.MeshStandardMaterial({
      map: stickerTex,
      transparent: true,
      alphaTest: 0.05,
      roughness: 0.26,
      metalness: 0.06,
      opacity: 0,
    })
    const mascotSticker = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36), mascotStickerMat)
    mascotSticker.position.set(2.14, -0.68, 0.442)
    mascotSticker.rotation.z = -0.13
    tagHit(mascotSticker, 'mascot')
    walkmanRoot.add(mascotSticker)

    let stickerDisposed = false
    const mascotImg = new Image()
    mascotImg.crossOrigin = 'anonymous'
    mascotImg.onload = () => {
      if (stickerDisposed) return
      const sctx = stickerCanvas.getContext('2d')
      if (!sctx) return
      sctx.clearRect(0, 0, 512, 512)
      const pad = 42
      const drawW = 512 - pad * 2
      const drawH = 512 - pad * 2

      // Create crisp die-cut white vinyl sticker outline by stamping a white silhouette around the cutout
      const maskCanvas = document.createElement('canvas')
      maskCanvas.width = 512
      maskCanvas.height = 512
      const mctx = maskCanvas.getContext('2d')
      if (mctx) {
        mctx.drawImage(mascotImg, pad, pad, drawW, drawH)
        mctx.globalCompositeOperation = 'source-in'
        mctx.fillStyle = '#FAF7F0'
        mctx.fillRect(0, 0, 512, 512)

        // Subtle sticker drop shadow
        sctx.save()
        sctx.shadowColor = 'rgba(10, 16, 28, 0.45)'
        sctx.shadowBlur = 14
        sctx.shadowOffsetX = 4
        sctx.shadowOffsetY = 6
        const borderR = 13
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2
          sctx.drawImage(maskCanvas, Math.cos(ang) * borderR, Math.sin(ang) * borderR)
        }
        sctx.restore()
      }

      // Draw crisp mascot art on top of white vinyl border
      sctx.drawImage(mascotImg, pad, pad, drawW, drawH)
      stickerTex.needsUpdate = true
      mascotStickerMat.opacity = 1
      mascotStickerMat.needsUpdate = true
    }
    mascotImg.src = '/mascot.png'

    // Recessed dark cassette compartment well on the left/center
    const bayBack = new THREE.Mesh(new THREE.BoxGeometry(4.12, 2.94, 0.16), darkMetalMat)
    bayBack.position.set(-0.74, -0.02, 0.1)
    tagHit(bayBack, 'cassette')
    walkmanRoot.add(bayBack)

    // Metallic spindle drive shafts inside the empty bay (visible when cassette ejects!)
    const spindleGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 16)
    spindleGeo.rotateX(Math.PI / 2)
    const leftSpindle = new THREE.Mesh(spindleGeo, chromeMat)
    leftSpindle.position.set(-1.36, -0.14, 0.2)
    walkmanRoot.add(leftSpindle)
    const rightSpindle = new THREE.Mesh(spindleGeo, chromeMat)
    rightSpindle.position.set(-0.12, -0.14, 0.2)
    walkmanRoot.add(rightSpindle)

    // Side metallic Volume Sliders (right edge)
    const sliderTrack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.18), darkMetalMat)
    sliderTrack.position.set(2.96, -0.15, 0.12)
    tagHit(sliderTrack, 'volume')
    walkmanRoot.add(sliderTrack)

    const volKnob = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.3), chromeMat)
    volKnob.position.set(3.01, -0.15, 0.15)
    tagHit(volKnob, 'volume')
    walkmanRoot.add(volKnob)

    // Glowing 3D Status LEDs on the aluminum faceplate
    const ledPowerMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.4,
    })
    const ledPower = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), ledPowerMat)
    ledPower.position.set(2.58, 0.48, 0.44)
    tagHit(ledPower, 'party')
    walkmanRoot.add(ledPower)

    const ledActiveMat = new THREE.MeshStandardMaterial({
      color: 0x451a1a,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
    const ledActive = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 16), ledActiveMat)
    ledActive.position.set(1.74, 0.48, 0.44)
    tagHit(ledActive, 'party')
    walkmanRoot.add(ledActive)

    // Dual headphone jack rings on top-right
    const jackGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 20)
    const jack1 = new THREE.Mesh(jackGeo, chromeMat)
    jack1.position.set(2.05, 1.82, 0.05)
    tagHit(jack1, 'party')
    walkmanRoot.add(jack1)
    const jack2 = new THREE.Mesh(jackGeo, chromeMat)
    jack2.position.set(2.52, 1.82, 0.05)
    tagHit(jack2, 'party')
    walkmanRoot.add(jack2)

    // =========================================================
    // 5 PHYSICAL TOP-EDGE 3D TRANSPORT BUTTONS (DEPRESS LIVE!)
    // =========================================================
    const makeTopBtn = (x: number, w: number, color: number, hitPart: string) => {
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.3,
        metalness: color === 0xd9e1eb ? 0.72 : 0.2,
      })
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, 0.54), mat)
      mesh.position.set(x, 1.94, 0.04)
      tagHit(mesh, hitPart)
      walkmanRoot.add(mesh)
      return mesh
    }

    const btnHotline = makeTopBtn(-2.38, 0.62, 0xf25c22, 'hotline') // Iconic Orange HOT LINE
    const btnRec = makeTopBtn(-1.62, 0.68, 0xe03131, 'rec') // Crimson REC
    const btnPlay = makeTopBtn(-0.82, 0.74, 0xd9e1eb, 'play') // Silver PLAY
    const btnRev = makeTopBtn(0.02, 0.72, 0x2b62ab, 'rev') // Cobalt REV
    const btnEject = makeTopBtn(0.84, 0.66, 0x2a3345, 'eject') // Dark EJECT / FLIP

    // =========================================================
    // 3D K7 CASSETTE INSIDE THE BAY (EJECTS & FLIPS MID-AIR!)
    // =========================================================
    const cassette = new THREE.Group()
    cassette.position.set(-0.74, -0.02, 0.34)
    walkmanRoot.add(cassette)

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x222836,
      roughness: 0.34,
      metalness: 0.18,
    })
    cassette.add(new THREE.Mesh(new THREE.BoxGeometry(3.84, 2.4, 0.33), shellMat))

    const innerBayMat = new THREE.MeshStandardMaterial({ color: 0x0b0f18, roughness: 0.85 })
    const innerBay = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.64, 0.334), innerBayMat)
    innerBay.position.set(0, -0.11, 0)
    cassette.add(innerBay)

    // Bottom trapezoidal tape-head bridge
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.46, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.42, metalness: 0.22 }),
    )
    bridge.position.set(0, -0.96, 0)
    cassette.add(bridge)

    // Magnetic oxide ribbon along bottom
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(1.96, 0.06, 0.392),
      new THREE.MeshStandardMaterial({ color: 0x4b2c1d, roughness: 0.28, metalness: 0.35 }),
    )
    ribbon.position.set(0, -1.16, 0)
    cassette.add(ribbon)

    // 5 metallic corner screws on K7 shell
    const k7ScrewGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.35, 14)
    k7ScrewGeo.rotateX(Math.PI / 2)
    for (const [sx, sy] of [
      [-1.74, 1.02],
      [1.74, 1.02],
      [-1.74, -1.02],
      [1.74, -1.02],
      [0, -0.88],
    ] as [number, number][]) {
      const s = new THREE.Mesh(k7ScrewGeo, chromeMat)
      s.position.set(sx, sy, 0)
      cassette.add(s)
    }

    // Dynamic Side A & Side B K7 Labels
    const labelGeo = new THREE.PlaneGeometry(3.6, 2.24)
    const labelMatA = new THREE.MeshStandardMaterial({
      map: drawCassetteLabelTexture('A', sideATitle, sideASubtitle, sideAAccent),
      transparent: true,
      roughness: 0.62,
    })
    labelMatARef.current = labelMatA
    const labelMeshA = new THREE.Mesh(labelGeo, labelMatA)
    labelMeshA.position.set(0, 0.015, 0.186)
    cassette.add(labelMeshA)

    const labelMatB = new THREE.MeshStandardMaterial({
      map: drawCassetteLabelTexture('B', sideBTitle, sideBSubtitle, sideBAccent),
      transparent: true,
      roughness: 0.62,
    })
    labelMatBRef.current = labelMatB
    const labelMeshB = new THREE.Mesh(labelGeo, labelMatB)
    labelMeshB.position.set(0, 0.015, -0.186)
    labelMeshB.rotation.y = Math.PI
    cassette.add(labelMeshB)

    // Left & Right 3D Sprocket Reels + Tape Packs
    const tapePackMat = new THREE.MeshStandardMaterial({
      color: 0x4b2c1d,
      roughness: 0.28,
      metalness: 0.32,
    })
    const packGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 32)
    packGeo.rotateX(Math.PI / 2)

    const leftReel = new THREE.Group()
    leftReel.position.set(-0.62, -0.11, 0)
    const leftPack = new THREE.Mesh(packGeo, tapePackMat)
    leftReel.add(leftPack)
    leftReel.add(buildSprocketHub())
    cassette.add(leftReel)

    const rightReel = new THREE.Group()
    rightReel.position.set(0.62, -0.11, 0)
    const rightPack = new THREE.Mesh(packGeo, tapePackMat)
    rightReel.add(rightPack)
    rightReel.add(buildSprocketHub())
    cassette.add(rightReel)

    // =========================================================
    // HINGED TRANSPARENT ACRYLIC CASSETTE DOOR (SWINGS OPEN!)
    // =========================================================
    const doorPivot = new THREE.Group()
    // Hinged along the bottom of the cassette bay
    doorPivot.position.set(-0.74, -1.52, 0.56)
    walkmanRoot.add(doorPivot)

    // Door surround frame (4 thin metallic bars + clear acrylic glass pane)
    const doorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x255699,
      roughness: 0.32,
      metalness: 0.56,
    })
    const dTop = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.2, 0.08), doorFrameMat)
    dTop.position.set(0, 2.94, 0)
    doorPivot.add(dTop)

    const dBot = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.2, 0.08), doorFrameMat)
    dBot.position.set(0, 0.08, 0)
    doorPivot.add(dBot)

    const dLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.04, 0.08), doorFrameMat)
    dLeft.position.set(-2.0, 1.51, 0)
    doorPivot.add(dLeft)

    const dRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.04, 0.08), doorFrameMat)
    dRight.position.set(2.0, 1.51, 0)
    doorPivot.add(dRight)

    // Clear smoked acrylic pane
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ec5ff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.1,
      reflectivity: 0.9,
      depthWrite: false,
    })
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(3.84, 2.68), glassMat)
    glassPane.position.set(0, 1.51, 0.03)
    doorPivot.add(glassPane)

    tagHit(cassette, 'cassette')
    tagHit(doorPivot, 'cassette')

    // Initial cassette orientation
    cassette.rotation.y = stateRef.current.side === 'A' ? 0 : Math.PI

    // Raycaster for fun click interactions on every physical part of the Walkman!
    const raycaster = new THREE.Raycaster()
    const ndcPointer = new THREE.Vector2()

    const raycastWalkmanPart = (clientX: number, clientY: number): string | null => {
      const rect = host.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return null
      ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndcPointer, camera)
      const hits = raycaster.intersectObjects(walkmanRoot.children, true)
      for (const hit of hits) {
        const part = hit.object.userData?.hitPart as string | undefined
        if (part) return part
      }
      return null
    }

    const triggerPartFunAction = (part: string) => {
      const st = stateRef.current
      if (part === 'hotline') {
        playMechClick('press')
        st.hotlineT = 0
        flashFunBadge('HOT LINE!')
      } else if (part === 'rec') {
        playMechClick('rec')
        st.funRecT = 0
        flashFunBadge('REC PULSE!')
      } else if (part === 'play') {
        playMechClick('press')
        st.funPlayT = 0
        flashFunBadge('GROOVE!')
      } else if (part === 'rev') {
        playMechClick('press')
        st.funRevT = 0
        flashFunBadge('TURBO REW!')
      } else if (part === 'eject') {
        playMechClick('eject')
        st.swapAnimT = 0
        flashFunBadge('EJECT!')
      } else if (part === 'cassette') {
        playMechClick('eject')
        if (st.flipAnimT < 0) {
          st.flipStartY = st.side === 'A' ? 0 : Math.PI
          st.flipEndY = st.flipStartY + Math.PI * 2
          st.flipAnimT = 0
          flashFunBadge('K7 FLIP!')
        } else {
          st.funRevT = 0
          flashFunBadge('TURBO SPIN!')
        }
      } else if (part === 'volume') {
        playMechClick('press')
        st.volNotch = (st.volNotch + 1) % 4
        st.volFlashT = 0
        const labels = ['VOL 2', 'VOL 5', 'VOL 8', 'VOL 11!']
        flashFunBadge(labels[st.volNotch])
      } else if (part === 'party') {
        playMechClick('press')
        st.funBoogieT = 0
        flashFunBadge('BOOGIE!')
      } else if (part === 'mascot') {
        playMechClick('press')
        st.funMascotT = 0
        st.winT = 0
        flashFunBadge('OIBAF!!')
      } else {
        // Playful cycling surprises when tapping the body/faceplate
        const trick = st.chassisTapIdx % 4
        st.chassisTapIdx += 1
        if (trick === 0) {
          playMechClick('eject')
          st.winT = 0
          flashFunBadge('360° SPIN!')
        } else if (trick === 1) {
          playMechClick('press')
          st.funBoogieT = 0
          flashFunBadge('BOOGIE!')
        } else if (trick === 2) {
          playMechClick('eject')
          st.funPeekT = 0
          flashFunBadge('PEEK!')
        } else {
          playMechClick('stop')
          st.missT = 0
          flashFunBadge('WIGGLE!')
        }
      }
    }

    // Pointer drag (orbit) + quick tap (fun interactive Walkman toys!)
    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return
      stateRef.current.dragging = true
      stateRef.current.dragStartX = e.clientX
      stateRef.current.dragStartY = e.clientY
      stateRef.current.downTime = performance.now()
      host.setPointerCapture?.(e.pointerId)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return
      const rect = host.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      stateRef.current.hoverX = nx * 0.22
      stateRef.current.hoverY = ny * 0.14

      if (stateRef.current.dragging) {
        const dx = (e.clientX - stateRef.current.dragStartX) / Math.max(120, rect.width)
        const dy = (e.clientY - stateRef.current.dragStartY) / Math.max(120, rect.height)
        stateRef.current.orbitX = Math.max(-0.95, Math.min(0.95, dx * 2.1))
        stateRef.current.orbitY = Math.max(-0.55, Math.min(0.55, dy * 1.4))
      } else {
        const hovered = raycastWalkmanPart(e.clientX, e.clientY)
        host.style.cursor = hovered ? 'pointer' : 'grab'
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      const wasDragging = stateRef.current.dragging
      stateRef.current.dragging = false
      if (!interactive || !wasDragging) return

      const dist = Math.hypot(
        e.clientX - stateRef.current.dragStartX,
        e.clientY - stateRef.current.dragStartY,
      )
      const elapsed = performance.now() - stateRef.current.downTime
      if (dist < 10 && elapsed < 450) {
        const hitPart = raycastWalkmanPart(e.clientX, e.clientY)
        if (hitPart) {
          triggerPartFunAction(hitPart)
        }
      }
    }

    const onPointerLeave = () => {
      stateRef.current.dragging = false
      stateRef.current.hoverX = 0
      stateRef.current.hoverY = 0
      host.style.cursor = 'grab'
    }

    host.addEventListener('pointerdown', onPointerDown)
    host.addEventListener('pointermove', onPointerMove)
    host.addEventListener('pointerup', onPointerUp)
    host.addEventListener('pointercancel', onPointerUp)
    host.addEventListener('pointerleave', onPointerLeave)

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect || rect.width < 10 || rect.height < 10) return
      width = rect.width
      height = rect.height
      camera.aspect = width / height
      baseCamZ = getIdealCamZ(camera.aspect)
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    ro.observe(host)

    let rafId = 0
    let lastTime = performance.now()
    const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, t)
    const smoothstep = (x: number) => {
      const c = Math.max(0, Math.min(1, x))
      return c * c * (3 - 2 * c)
    }

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      const st = stateRef.current

      // Spring-return manual orbit when not dragging
      if (!st.dragging) {
        st.orbitX = lerp(st.orbitX, 0, dt * 4.5)
        st.orbitY = lerp(st.orbitY, 0, dt * 4.5)
      }

      // 1. TOP-EDGE 3D BUTTON POSITIONS (Physically depress on transport OR fun clicks!)
      const restY = 1.94
      const pressedY = 1.74
      const hotlinePressed = st.hotlineT >= 0 && st.hotlineT < 0.28
      const recPressed = st.transport === 'recording' || (st.funRecT >= 0 && st.funRecT < 0.45)
      const playPressed =
        st.transport === 'playing-forward' || (st.funPlayT >= 0 && st.funPlayT < 0.65)
      const revPressed =
        st.transport === 'playing-reverse' || (st.funRevT >= 0 && st.funRevT < 0.7)
      const ejectPressed =
        (st.flipAnimT >= 0 && st.flipAnimT < 0.3) ||
        (st.swapAnimT >= 0 && st.swapAnimT < 0.3) ||
        (st.funPeekT >= 0 && st.funPeekT < 0.25) ||
        st.transport === 'ejecting'

      btnHotline.position.y = lerp(btnHotline.position.y, hotlinePressed ? pressedY : restY, dt * 18)
      btnRec.position.y = lerp(btnRec.position.y, recPressed ? pressedY : restY, dt * 16)
      btnPlay.position.y = lerp(btnPlay.position.y, playPressed ? pressedY : restY, dt * 16)
      btnRev.position.y = lerp(btnRev.position.y, revPressed ? pressedY : restY, dt * 16)
      btnEject.position.y = lerp(btnEject.position.y, ejectPressed ? pressedY : restY, dt * 16)

      // Volume knob responds to BOTH manual notch clicks & live audio VU!
      const notchOffset = -0.48 + (st.volNotch / 3) * 0.76
      const targetVolY = Math.min(0.42, notchOffset + st.vuLevel * 0.35)
      volKnob.position.y = lerp(volKnob.position.y, targetVolY, dt * 14)

      // 2. REEL SPIN + TAPE TRANSFER
      let angularVel = -0.15
      if (st.transport === 'recording' || st.transport === 'playing-forward') {
        angularVel = -2.8
      } else if (st.transport === 'playing-reverse') {
        angularVel = 6.8 // fast dramatic rewind spin!
      }
      if (st.funRevT >= 0) angularVel = 18.0
      else if (st.funRecT >= 0) angularVel = -10.0
      else if (st.funPlayT >= 0) angularVel = -5.5
      else if (st.funBoogieT >= 0) angularVel = Math.sin(st.funBoogieT * 10) * 8.0

      leftReel.rotation.z += angularVel * dt
      rightReel.rotation.z += angularVel * dt

      const p = Math.max(0, Math.min(1, st.progress))
      const lScale = 1.04 - p * 0.28
      const rScale = 0.76 + p * 0.28
      leftPack.scale.set(lScale, lScale, 1)
      rightPack.scale.set(rScale, rScale, 1)

      // 3. HINGED DOOR + 3D CASSETTE FLIP CHOREOGRAPHY
      let doorAngle = 0
      let k7PosX = -0.74
      let k7PosY = -0.02
      let k7PosZ = 0.34
      let k7RotY = st.side === 'A' ? 0 : Math.PI
      let k7RotX = 0
      let k7RotZ = 0

      if (st.flipAnimT >= 0) {
        st.flipAnimT += dt
        const t = st.flipAnimT
        const TOTAL = 1.32
        if (t >= TOTAL) {
          st.flipAnimT = -1
        } else {
          // Door swings open smoothly 0..0.22, holds open 0.22..1.08, snaps shut 1.08..1.32
          if (t < 0.22) {
            doorAngle = smoothstep(t / 0.22) * 1.02
          } else if (t < 1.08) {
            doorAngle = 1.02
          } else {
            doorAngle = (1 - smoothstep((t - 1.08) / 0.24)) * 1.02
          }

          // Cassette glides out 0.16..0.42, flips mid-air 0.36..0.92, seats back 0.86..1.12
          const pop =
            t < 0.16
              ? 0
              : t < 0.44
                ? smoothstep((t - 0.16) / 0.28)
                : t < 0.86
                  ? 1
                  : t < 1.12
                    ? 1 - smoothstep((t - 0.86) / 0.26)
                    : 0

          k7PosZ = 0.34 + pop * 1.85
          k7PosY = -0.02 + pop * 0.45
          k7PosX = -0.74 + pop * 0.35

          const spinPhase = smoothstep((t - 0.34) / 0.56)
          k7RotY = st.flipStartY + (st.flipEndY - st.flipStartY) * spinPhase
          k7RotX = Math.sin(spinPhase * Math.PI) * 0.26
          k7RotZ = Math.sin(spinPhase * Math.PI) * -0.12
        }
      } else if (st.swapAnimT >= 0) {
        st.swapAnimT += dt
        const t = st.swapAnimT
        const TOTAL = 1.15
        if (t >= TOTAL) {
          st.swapAnimT = -1
        } else {
          doorAngle =
            t < 0.2
              ? smoothstep(t / 0.2) * 0.95
              : t < 0.9
                ? 0.95
                : (1 - smoothstep((t - 0.9) / 0.25)) * 0.95

          if (t < 0.52) {
            // Old tape slides up & out
            const out = smoothstep((t - 0.12) / 0.38)
            k7PosY = -0.02 + out * 3.1
            k7PosZ = 0.34 + out * 0.9
          } else {
            // Fresh tape drops in from above
            const drop = 1 - smoothstep((t - 0.52) / 0.42)
            k7PosY = -0.02 + drop * 3.1
            k7PosZ = 0.34 + drop * 0.9
          }
        }
      } else if (st.funPeekT >= 0) {
        st.funPeekT += dt
        const TOTAL = 0.85
        if (st.funPeekT >= TOTAL) {
          st.funPeekT = -1
        } else {
          const pP = Math.sin((st.funPeekT / TOTAL) * Math.PI)
          doorAngle = pP * 0.88
          k7PosZ = 0.34 + pP * 0.68
          k7PosY = -0.02 + pP * 0.24
          k7RotX = pP * -0.14
        }
      }

      doorPivot.rotation.x = lerp(doorPivot.rotation.x, doorAngle, dt * 18)
      cassette.position.set(k7PosX, k7PosY, k7PosZ)
      cassette.rotation.set(k7RotX, k7RotY, k7RotZ)

      // 4. WHOLE-WALKMAN DYNAMIC BODY REACTIONS (Hotline hop, Win spin, Miss wobble, Mic thump!)
      let extraRotX = 0
      let extraRotY = 0
      let extraRotZ = 0
      let extraPosY = 0
      let glowColor = 0x000000
      let glowStrength = 0

      if (st.hotlineT >= 0) {
        st.hotlineT += dt
        if (st.hotlineT >= 0.48) {
          st.hotlineT = -1
        } else {
          const pH = st.hotlineT / 0.48
          extraPosY += Math.sin(pH * Math.PI) * 0.24
          extraRotX += Math.sin(pH * Math.PI) * -0.16
          glowColor = 0xf25c22
          glowStrength = Math.sin(pH * Math.PI) * 3.2
        }
      }

      if (st.winT >= 0) {
        st.winT += dt
        if (st.winT >= 0.95) {
          st.winT = -1
        } else {
          const pW = smoothstep(st.winT / 0.95)
          extraRotY += pW * Math.PI * 2
          extraPosY += Math.sin(pW * Math.PI) * 0.38
          glowColor = 0x22c55e
          glowStrength = Math.sin(pW * Math.PI) * 3.6
        }
      }

      if (st.missT >= 0) {
        st.missT += dt
        if (st.missT >= 0.65) {
          st.missT = -1
        } else {
          const decay = 1 - st.missT / 0.65
          extraRotZ += Math.sin(st.missT * 34) * 0.16 * decay
          extraRotY += Math.sin(st.missT * 26) * 0.22 * decay
          glowColor = 0xe03131
          glowStrength = decay * 2.8
        }
      }

      if (st.funRecT >= 0) {
        st.funRecT += dt
        if (st.funRecT >= 0.65) {
          st.funRecT = -1
        } else {
          const pR = Math.sin((st.funRecT / 0.65) * Math.PI)
          extraPosY += pR * 0.16
          extraRotX -= pR * 0.12
          glowColor = 0xe03131
          glowStrength = Math.max(glowStrength, pR * 3.4)
        }
      }

      if (st.funPlayT >= 0) {
        st.funPlayT += dt
        if (st.funPlayT >= 0.85) {
          st.funPlayT = -1
        } else {
          const pPl = st.funPlayT / 0.85
          extraRotX += Math.sin(pPl * Math.PI * 4) * 0.08
          extraPosY += Math.abs(Math.sin(pPl * Math.PI * 2)) * 0.14
          glowColor = 0x22c55e
          glowStrength = Math.max(glowStrength, 2.4 * (1 - pPl))
        }
      }

      if (st.funRevT >= 0) {
        st.funRevT += dt
        if (st.funRevT >= 0.85) {
          st.funRevT = -1
        } else {
          const pRv = Math.sin((st.funRevT / 0.85) * Math.PI)
          extraRotZ += pRv * 0.14
          extraRotY -= pRv * 0.22
          glowColor = 0xf25c22
          glowStrength = Math.max(glowStrength, pRv * 3.2)
        }
      }

      if (st.volFlashT >= 0) {
        st.volFlashT += dt
        if (st.volFlashT >= 0.45) {
          st.volFlashT = -1
        } else {
          const pV = Math.sin((st.volFlashT / 0.45) * Math.PI)
          extraRotZ -= pV * 0.09
          extraPosY += pV * 0.12
          glowColor = st.volNotch === 3 ? 0xf25c22 : 0x38bdf8
          glowStrength = Math.max(glowStrength, pV * 2.8)
        }
      }

      if (st.funBoogieT >= 0) {
        st.funBoogieT += dt
        const TOTAL = 2.0
        if (st.funBoogieT >= TOTAL) {
          st.funBoogieT = -1
          ledPowerMat.color.setHex(0x22c55e)
          ledPowerMat.emissive.setHex(0x22c55e)
          ledPowerMat.emissiveIntensity = 1.4
        } else {
          const decay = 1 - st.funBoogieT / TOTAL
          extraRotZ += Math.sin(st.funBoogieT * 14) * 0.14 * decay
          extraRotY += Math.cos(st.funBoogieT * 7) * 0.24 * decay
          extraPosY += Math.abs(Math.sin(st.funBoogieT * 14)) * 0.22 * decay
          const discoPalette = [0xf25c22, 0x22c55e, 0x38bdf8, 0xe879f9, 0xfacc15]
          const cIdx = Math.floor(st.funBoogieT * 10) % discoPalette.length
          const discoHex = discoPalette[cIdx]
          glowColor = discoHex
          glowStrength = 3.2 * decay
          ledPowerMat.color.setHex(discoHex)
          ledPowerMat.emissive.setHex(discoHex)
          ledPowerMat.emissiveIntensity = 2.6
        }
      }

      if (st.funMascotT >= 0) {
        st.funMascotT += dt
        const TOTAL = 0.85
        if (st.funMascotT >= TOTAL) {
          st.funMascotT = -1
          mascotSticker.position.z = 0.442
          mascotSticker.scale.set(1, 1, 1)
          mascotSticker.rotation.z = -0.13
        } else {
          const pM = Math.sin((st.funMascotT / TOTAL) * Math.PI)
          mascotSticker.position.z = 0.442 + pM * 0.22
          const sc = 1 + pM * 0.22
          mascotSticker.scale.set(sc, sc, 1)
          mascotSticker.rotation.z = -0.13 + Math.sin(st.funMascotT * 26) * 0.22 * pM
        }
      }

      // Live transport LED & torque tilt
      if (st.funBoogieT >= 0) {
        const discoHex = glowColor || 0xf25c22
        ledActiveMat.color.setHex(discoHex)
        ledActiveMat.emissive.setHex(discoHex)
        ledActiveMat.emissiveIntensity = 2.4
      } else if (st.transport === 'recording' || st.funRecT >= 0) {
        glowColor = 0xe03131
        glowStrength = Math.max(glowStrength, 1.8 + st.vuLevel * 2.6)
        extraPosY += st.vuLevel * 0.05
        extraRotX -= 0.06
        ledActiveMat.color.setHex(0xff3b30)
        ledActiveMat.emissive.setHex(0xff2a20)
        ledActiveMat.emissiveIntensity = 1.8 + st.vuLevel * 2.0
      } else if (st.transport === 'playing-reverse' || st.funRevT >= 0) {
        glowColor = 0xf25c22
        glowStrength = Math.max(glowStrength, 2.2)
        extraRotZ += 0.055 // subtle rewind torque lean!
        ledActiveMat.color.setHex(0xf25c22)
        ledActiveMat.emissive.setHex(0xf25c22)
        ledActiveMat.emissiveIntensity = 2.0
      } else if (st.transport === 'playing-forward' || st.funPlayT >= 0) {
        glowColor = 0x22c55e
        glowStrength = Math.max(glowStrength, 1.3)
        ledActiveMat.color.setHex(0x22c55e)
        ledActiveMat.emissive.setHex(0x22c55e)
        ledActiveMat.emissiveIntensity = 1.5
      } else {
        ledActiveMat.color.setHex(0x2a2f3d)
        ledActiveMat.emissive.setHex(0x000000)
        ledActiveMat.emissiveIntensity = 0
      }

      statusGlow.color.setHex(glowColor || 0x111111)
      statusGlow.intensity = lerp(statusGlow.intensity, glowStrength, dt * 12)

      // Smooth hero 3/4 resting presentation + pointer orbit + floating breath
      const baseRotY = -0.14 + st.orbitX + st.hoverX + extraRotY
      const baseRotX = 0.08 + st.orbitY + st.hoverY + extraRotX + Math.sin(now * 0.0015) * 0.02
      const baseRotZ = extraRotZ
      const basePosY = Math.sin(now * 0.0018) * 0.045 + extraPosY

      walkmanRoot.rotation.y = lerp(walkmanRoot.rotation.y, baseRotY, dt * 9)
      walkmanRoot.rotation.x = lerp(walkmanRoot.rotation.x, baseRotX, dt * 9)
      walkmanRoot.rotation.z = lerp(walkmanRoot.rotation.z, baseRotZ, dt * 10)
      walkmanRoot.position.y = lerp(walkmanRoot.position.y, basePosY, dt * 10)

      // Dynamic camera subtle zoom-in when recording or zoom-out slightly when flipping!
      const targetCamZ =
        st.flipAnimT >= 0 ? baseCamZ + 0.65 : st.transport === 'recording' ? baseCamZ - 0.45 : baseCamZ
      camera.position.z = lerp(camera.position.z, targetCamZ, dt * 5)

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerup', onPointerUp)
      host.removeEventListener('pointercancel', onPointerUp)
      host.removeEventListener('pointerleave', onPointerLeave)
      brushedFaceMat.map?.dispose()
      brushedFaceMat.dispose()
      stickerDisposed = true
      stickerTex.dispose()
      mascotStickerMat.dispose()
      labelMatA.map?.dispose()
      labelMatA.dispose()
      labelMatB.map?.dispose()
      labelMatB.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement)
      }
      labelMatARef.current = null
      labelMatBRef.current = null
    }
  }, [interactive])

  return (
    <div
      className={`cassette-window relative w-full overflow-hidden rounded-2xl ${heightClass}`}
      aria-label={`Interactive 3D Walkman holding K7 Side ${side}`}
    >
      {/* Subtle studio horizon glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(45, 98, 171, 0.24) 0%, rgba(12, 16, 25, 0.85) 75%)',
        }}
        aria-hidden="true"
      />

      {/* Minimal live transport LED indicator */}
      <div className="pointer-events-none absolute top-1.5 left-2.5 z-20 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider uppercase sm:top-2 sm:left-3 sm:text-xs">
        <span
          className={`h-2 w-2 rounded-full ${
            transport === 'recording'
              ? 'bg-[#E03131] shadow-[0_0_8px_#E03131]'
              : transport === 'playing-reverse'
                ? 'bg-[#F25C22] shadow-[0_0_8px_#F25C22]'
                : transport === 'playing-forward'
                  ? 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]'
                  : 'bg-[#64748B]'
          }`}
        />
        <span className="text-[#E2E8F0]">
          {transport === 'recording'
            ? 'REC'
            : transport === 'playing-reverse'
              ? 'REV'
              : transport === 'playing-forward'
                ? 'PLAY'
                : `SIDE ${side}`}
        </span>
      </div>

      {/* Interactive 3D Flip K7 trigger button */}
      {onManualFlip && (
        <button
          type="button"
          onClick={onManualFlip}
          title="Open Walkman door & flip K7"
          className="absolute top-1.5 right-2 z-20 inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/20 bg-[#0B0F18]/80 px-2 py-0.5 font-mono text-[11px] font-bold text-[#E2E8F0] transition-colors hover:border-[#F25C22] hover:text-white sm:top-2 sm:right-2.5 sm:px-2.5 sm:py-1 sm:text-xs"
        >
          <Rotate3d className="h-3.5 w-3.5 text-[#F25C22]" />
          FLIP
        </button>
      )}

      {/* Fun transient reaction badge when clicking parts of the 3D Walkman */}
      {funBadge && (
        <div
          aria-live="polite"
          className="animate-deck-in pointer-events-none absolute bottom-2.5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#F25C22]/70 bg-[#0B0F18]/90 px-3 py-1 font-mono text-xs font-bold tracking-wider text-[#FDBA74] uppercase shadow-lg sm:text-sm"
        >
          {funBadge}
        </div>
      )}

      <div ref={containerRef} className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing" />
    </div>
  )
}
