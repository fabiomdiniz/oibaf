import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export type CassetteTransport =
  | 'idle'
  | 'recording'
  | 'playing-forward'
  | 'playing-reverse'
  | 'ejecting'

interface CassetteDeck3DProps {
  transport: CassetteTransport
  side: 'A' | 'B'
  /** 0..1 playback/recording progress; drives real tape-pack transfer between spools */
  progress: number
  labelTitle: string
  labelSubtitle: string
  accentColor?: string
  interactive?: boolean
  heightClass?: string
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
  if (!ctx) {
    return new THREE.CanvasTexture(canvas)
  }

  // Outer transparent margin (cassette plastic shows around the sticker)
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  // Cream vintage TDK/Sony HF paper sticker body with rounded corners
  const padX = 56
  const padY = 44
  const w = canvas.width - padX * 2
  const h = 420
  const r = 24

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(padX, padY, w, h, r)
  ctx.clip()

  // Warm cream paper base
  ctx.fillStyle = '#F5EFE0'
  ctx.fillRect(padX, padY, w, h)

  // Classic top color stripes (Sony HF / TDK SA vibe)
  ctx.fillStyle = accentColor
  ctx.fillRect(padX, padY, w, 92)
  ctx.fillStyle = '#182235'
  ctx.fillRect(padX, padY + 92, w, 12)
  ctx.fillStyle = '#F25C22'
  ctx.fillRect(padX, padY + 104, w, 7)

  // Ruled ballpoint handwriting lines on cream area
  ctx.strokeStyle = 'rgba(28, 43, 75, 0.22)'
  ctx.lineWidth = 2
  for (let y = padY + 155; y <= padY + 225; y += 36) {
    ctx.beginPath()
    ctx.moveTo(padX + 128, y)
    ctx.lineTo(padX + w - 36, y)
    ctx.stroke()
  }

  // Bold Side A / Side B badge block
  ctx.fillStyle = '#162032'
  ctx.beginPath()
  ctx.roundRect(padX + 28, padY + 128, 76, 76, 10)
  ctx.fill()
  ctx.fillStyle = '#F5EFE0'
  ctx.font = 'bold 54px "Chakra Petch", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(side, padX + 66, padY + 168)

  // Top header technical silk-screen text
  ctx.fillStyle = '#FAF7F0'
  ctx.font = 'bold 34px "Chakra Petch", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('OIBAF • K7-90', padX + 30, padY + 50)

  ctx.font = '600 22px "JetBrains Mono", monospace'
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(250, 247, 240, 0.9)'
  ctx.fillText('HIGH BIAS • CrO2', padX + w - 30, padY + 48)

  // Handwritten title in blue-black Sharpie/ballpoint
  ctx.fillStyle = '#162442'
  ctx.font = '700 48px "Caveat", cursive, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const clippedTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title
  ctx.fillText(clippedTitle || `Side ${side} Recording`, padX + 132, padY + 160)

  // Subtitle in mono stamp
  ctx.fillStyle = '#4B5568'
  ctx.font = '700 22px "JetBrains Mono", monospace'
  ctx.fillText(subtitle.toUpperCase(), padX + 132, padY + 206)

  // Cut out the central transparent reel viewing window!
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.roundRect(padX + 148, padY + 236, w - 296, 152, 20)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'

  // Crisp metallic frame around cutout window + metric scale ticks (100 50 0)
  ctx.strokeStyle = '#182235'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.roundRect(padX + 148, padY + 236, w - 296, 152, 20)
  ctx.stroke()

  ctx.fillStyle = '#182235'
  ctx.font = '700 18px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText('100      50      0', padX + w / 2, padY + 408)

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
    color: 0xf6f3ea,
    roughness: 0.35,
    metalness: 0.08,
  })
  const darkInnerMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.9,
  })

  // Main white hub ring (cleanly behind z=±0.248 label sticker, proud of tape pack)
  const ringGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.466, 32)
  ringGeo.rotateX(Math.PI / 2)
  hub.add(new THREE.Mesh(ringGeo, hubMat))

  // Hollow spindle center
  const holeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.478, 24)
  holeGeo.rotateX(Math.PI / 2)
  hub.add(new THREE.Mesh(holeGeo, darkInnerMat))

  // 6 authentic K7 sprocket gear teeth pointing inward + radial ribs
  const toothGeo = new THREE.BoxGeometry(0.065, 0.11, 0.482)
  const spokeGeo = new THREE.BoxGeometry(0.042, 0.25, 0.472)
  const spokeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd2dc,
    roughness: 0.45,
  })

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2
    const tooth = new THREE.Mesh(toothGeo, hubMat)
    tooth.position.set(Math.cos(angle) * 0.16, Math.sin(angle) * 0.16, 0)
    tooth.rotation.z = angle + Math.PI / 2
    hub.add(tooth)

    const spoke = new THREE.Mesh(spokeGeo, spokeMat)
    spoke.position.set(Math.cos(angle) * 0.26, Math.sin(angle) * 0.26, 0)
    spoke.rotation.z = angle + Math.PI / 2
    hub.add(spoke)
  }

  return hub
}

/**
 * Interactive Three.js 3D K7 Cassette running inside the Walkman's smoky acrylic bay.
 * Spools physically rotate clockwise (play/record) or rapidly counter-clockwise (reverse),
 * magnetic tape transfers between left & right hubs, and switching Side A/B triggers a real 180° 3D flip.
 */
export function CassetteDeck3D({
  transport,
  side,
  progress,
  labelTitle,
  labelSubtitle,
  accentColor = '#1F4E8C',
  interactive = true,
  heightClass = 'h-48 sm:h-52',
}: CassetteDeck3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)

  // Live animation refs so WebGL loop never restarts on prop updates
  const stateRef = useRef({
    transport,
    side,
    progress,
    targetFlipY: side === 'A' ? 0 : Math.PI,
    pointerX: 0,
    pointerY: 0,
    dragging: false,
  })

  const labelMatARef = useRef<THREE.MeshStandardMaterial | null>(null)
  const labelMatBRef = useRef<THREE.MeshStandardMaterial | null>(null)

  useEffect(() => {
    stateRef.current.transport = transport
    stateRef.current.progress = progress
    stateRef.current.side = side
    stateRef.current.targetFlipY = side === 'A' ? 0 : Math.PI
  }, [transport, side, progress])

  // Update dynamic K7 canvas label textures whenever title/subtitle/accent/side changes
  useEffect(() => {
    if (side === 'A' && labelMatARef.current) {
      const old = labelMatARef.current.map
      const next = drawCassetteLabelTexture('A', labelTitle, labelSubtitle, accentColor)
      labelMatARef.current.map = next
      labelMatARef.current.needsUpdate = true
      old?.dispose()
    }
    if (side === 'B' && labelMatBRef.current) {
      const old = labelMatBRef.current.map
      const next = drawCassetteLabelTexture('B', labelTitle, labelSubtitle, accentColor)
      labelMatBRef.current.map = next
      labelMatBRef.current.needsUpdate = true
      old?.dispose()
    }
  }, [side, labelTitle, labelSubtitle, accentColor])

  useEffect(() => {
    const host = containerRef.current
    if (!host) return

    let width = host.clientWidth || 360
    let height = host.clientHeight || 200

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 40)
    camera.position.set(0, 0.15, 7.1)
    camera.lookAt(0, 0, 0)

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
    renderer.toneMappingExposure = 1.12
    host.appendChild(renderer.domElement)

    // Studio hardware lighting
    const ambient = new THREE.AmbientLight(0xdbe7ff, 0.95)
    scene.add(ambient)

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55)
    keyLight.position.set(3.5, 5.2, 6.4)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x5da2ff, 0.9)
    rimLight.position.set(-4.5, -2.5, 3.2)
    scene.add(rimLight)

    const recGlow = new THREE.PointLight(0xff3322, 0, 7)
    recGlow.position.set(2.4, 1.2, 2.2)
    scene.add(recGlow)

    // =========================================================
    // BUILD 3D K7 CASSETTE ASSEMBLY
    // =========================================================
    const cassette = new THREE.Group()
    scene.add(cassette)

    // 1. Main smoked polycarbonate shell
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x222836,
      roughness: 0.34,
      metalness: 0.18,
    })
    const shellGeo = new THREE.BoxGeometry(5.1, 3.18, 0.44)
    const shellMesh = new THREE.Mesh(shellGeo, shellMat)
    cassette.add(shellMesh)

    // Recessed dark backing plate behind the reels
    const bayMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f18,
      roughness: 0.85,
      metalness: 0.08,
    })
    const bayGeo = new THREE.BoxGeometry(2.96, 0.84, 0.444)
    const bayMesh = new THREE.Mesh(bayGeo, bayMat)
    bayMesh.position.set(0, -0.15, 0)
    cassette.add(bayMesh)

    // 2. Bottom trapezoidal tape-head bridge (iconic K7 silhouette)
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      roughness: 0.42,
      metalness: 0.22,
    })
    const bridgeGeo = new THREE.BoxGeometry(3.45, 0.62, 0.52)
    const bridgeMesh = new THREE.Mesh(bridgeGeo, bridgeMat)
    bridgeMesh.position.set(0, -1.28, 0)
    cassette.add(bridgeMesh)

    // Exposed magnetic oxide tape ribbon running along the bottom slot
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0x3b2419,
      roughness: 0.28,
      metalness: 0.35,
    })
    const ribbonGeo = new THREE.BoxGeometry(2.6, 0.08, 0.535)
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat)
    ribbonMesh.position.set(0, -1.53, 0)
    cassette.add(ribbonMesh)

    // 3. Five corner metallic Philips screws (front & back)
    const screwGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.47, 16)
    screwGeo.rotateX(Math.PI / 2)
    const screwMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.85,
    })
    const screwCoords: [number, number][] = [
      [-2.32, 1.36],
      [2.32, 1.36],
      [-2.32, -1.36],
      [2.32, -1.36],
      [0, -1.16],
    ]
    for (const [sx, sy] of screwCoords) {
      const screw = new THREE.Mesh(screwGeo, screwMat)
      screw.position.set(sx, sy, 0)
      cassette.add(screw)
    }

    // 4. Side A & Side B Dynamic Printed Labels
    const labelGeo = new THREE.PlaneGeometry(4.78, 2.98)

    const texA = drawCassetteLabelTexture('A', labelTitle, labelSubtitle, accentColor)
    const labelMatA = new THREE.MeshStandardMaterial({
      map: texA,
      transparent: true,
      roughness: 0.62,
      metalness: 0.04,
    })
    labelMatARef.current = labelMatA
    const labelMeshA = new THREE.Mesh(labelGeo, labelMatA)
    labelMeshA.position.set(0, 0.02, 0.248)
    cassette.add(labelMeshA)

    const texB = drawCassetteLabelTexture(
      'B',
      'Side B • Reverse Mimic',
      'OIBAF • PASS & PLAY',
      '#F25C22',
    )
    const labelMatB = new THREE.MeshStandardMaterial({
      map: texB,
      transparent: true,
      roughness: 0.62,
      metalness: 0.04,
    })
    labelMatBRef.current = labelMatB
    const labelMeshB = new THREE.Mesh(labelGeo, labelMatB)
    labelMeshB.position.set(0, 0.02, -0.248)
    labelMeshB.rotation.y = Math.PI
    cassette.add(labelMeshB)

    // 5. Left & Right Spinning Reels + Dynamic Magnetic Tape Packs (centered in window cutout!)
    const tapePackMat = new THREE.MeshStandardMaterial({
      color: 0x4b2c1d,
      roughness: 0.28,
      metalness: 0.32,
    })
    const packGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.456, 36)
    packGeo.rotateX(Math.PI / 2)

    const leftReel = new THREE.Group()
    leftReel.position.set(-0.82, -0.15, 0)
    const leftPack = new THREE.Mesh(packGeo, tapePackMat)
    leftReel.add(leftPack)
    leftReel.add(buildSprocketHub())
    cassette.add(leftReel)

    const rightReel = new THREE.Group()
    rightReel.position.set(0.82, -0.15, 0)
    const rightPack = new THREE.Mesh(packGeo, tapePackMat)
    rightReel.add(rightPack)
    rightReel.add(buildSprocketHub())
    cassette.add(rightReel)

    // Initial rotation matching side
    cassette.rotation.y = stateRef.current.targetFlipY

    // Pointer tilt interaction
    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return
      const rect = host.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      stateRef.current.pointerX = nx * 0.26
      stateRef.current.pointerY = ny * 0.16
    }

    const onPointerLeave = () => {
      stateRef.current.pointerX = 0
      stateRef.current.pointerY = 0
    }

    host.addEventListener('pointermove', onPointerMove)
    host.addEventListener('pointerleave', onPointerLeave)

    // Responsive resize observer
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect || rect.width < 10 || rect.height < 10) return
      width = rect.width
      height = rect.height
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    ro.observe(host)

    let rafId = 0
    let lastTime = performance.now()
    let currentFlipY = stateRef.current.targetFlipY

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      const st = stateRef.current

      // Smooth 180° physical flip when switching Side A <-> Side B
      const flipDelta = st.targetFlipY - currentFlipY
      currentFlipY += flipDelta * Math.min(1, dt * 8.5)
      const flipMidAir = Math.sin(Math.min(1, Math.abs(flipDelta) / Math.PI) * Math.PI)

      // Spin reels based on transport mode
      let angularVel = 0
      if (st.transport === 'recording' || st.transport === 'playing-forward') {
        angularVel = -2.6 // clockwise forward spin
      } else if (st.transport === 'playing-reverse') {
        angularVel = 5.9 // energetic counter-clockwise reverse spin!
      } else if (st.transport === 'ejecting') {
        angularVel = 0.8
      } else {
        angularVel = -0.18 // subtle alive idle drift
      }

      leftReel.rotation.z += angularVel * dt
      rightReel.rotation.z += angularVel * dt

      // Transfer tape pack volume smoothly between left & right reels
      const p = Math.max(0, Math.min(1, st.progress))
      const leftScale = 1.02 - p * 0.28
      const rightScale = 0.74 + p * 0.28
      leftPack.scale.set(leftScale, leftScale, 1)
      rightPack.scale.set(rightScale, rightScale, 1)

      // Recording red LED reflection pulse
      if (st.transport === 'recording') {
        recGlow.intensity = 2.6 + Math.sin(now * 0.008) * 1.1
      } else {
        recGlow.intensity += (0 - recGlow.intensity) * Math.min(1, dt * 8)
      }

      // Apply smooth tilt + pop-out lift during Side A/B flip
      const targetRotX = st.pointerY + Math.sin(now * 0.0014) * 0.025
      const targetRotY = currentFlipY + st.pointerX
      cassette.rotation.x += (targetRotX - cassette.rotation.x) * Math.min(1, dt * 8)
      cassette.rotation.y += (targetRotY - cassette.rotation.y) * Math.min(1, dt * 10)
      cassette.position.z = flipMidAir * 1.05
      cassette.position.y = flipMidAir * 0.14

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerleave', onPointerLeave)
      shellGeo.dispose()
      shellMat.dispose()
      bayGeo.dispose()
      bayMat.dispose()
      bridgeGeo.dispose()
      bridgeMat.dispose()
      ribbonGeo.dispose()
      ribbonMat.dispose()
      screwGeo.dispose()
      screwMat.dispose()
      labelGeo.dispose()
      labelMatA.map?.dispose()
      labelMatA.dispose()
      labelMatB.map?.dispose()
      labelMatB.dispose()
      packGeo.dispose()
      tapePackMat.dispose()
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
      className={`cassette-window relative w-full overflow-hidden rounded-xl ${heightClass}`}
      aria-label={`3D K7 Cassette Side ${side} — ${labelTitle}`}
    >
      {/* Subtle acrylic glass sheen across top-left corner */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'linear-gradient(128deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.03) 28%, transparent 45%)',
        }}
        aria-hidden="true"
      />

      {/* Transport status HUD micro-badge etched inside window */}
      <div className="pointer-events-none absolute top-2.5 left-3 z-20 flex items-center gap-2 font-mono text-[10px] font-bold tracking-wider uppercase">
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
        <span className="text-[#CBD5E1]">
          {transport === 'recording'
            ? '● REC'
            : transport === 'playing-reverse'
              ? '◀◀ REV PLAY'
              : transport === 'playing-forward'
                ? '▶ PLAY'
                : `SIDE ${side} LOADED`}
        </span>
      </div>

      {/* Subtle corner side pill */}
      <div className="pointer-events-none absolute top-2.5 right-3 z-20 rounded bg-[#0B0F18]/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#94A3B8]">
        K7 • {side}
      </div>

      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
    </div>
  )
}
