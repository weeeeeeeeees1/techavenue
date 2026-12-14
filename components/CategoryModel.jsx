'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { useGLTF, OrbitControls, Center, Bounds, Environment } from '@react-three/drei'

import { NeutralToneMapping } from 'three'
import StudioProduct from './StudioProduct'
import { studioMap, studioProfile } from './categoryStudio'

useGLTF.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')

const zero = [0, 0, 0]
function PauseOnScroll() {
  const controls = useThree(s => s.controls)
  useEffect(() => {
    if (!controls) return
    let timer
    const onScroll = () => {
      controls.autoRotate = false
      clearTimeout(timer)
      timer = setTimeout(() => { controls.autoRotate = true }, 250)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); clearTimeout(timer) }
  }, [controls])
  return null
}

function Model({ url, rotation }) {
  const { scene } = useGLTF(url)
  return (
    <Center>
      <primitive object={scene} rotation={rotation} />
    </Center>
  )
}

export default function CategoryModel({ url, rotation = zero, view, onReady }) {
  const [reduced, setReduced] = useState(false)
  const wrapRef = useRef(null)
  // Only ever create the WebGL context once the card is near the viewport,
  // and only run the render loop while it's actually on screen. This keeps all
  // 8 canvases from rendering at once (and from stealing frames from the hero
  // video while the categories are still below the fold).
  const [activated, setActivated] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let inFrame = false
    const update = () => {
      setReduced(motion.matches)
      setVisible(inFrame && !document.hidden)
    }
    const warm = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setActivated(true)
      warm.disconnect()
    }, { rootMargin: '250px 0px' })
    const io = new IntersectionObserver(([entry]) => {
      inFrame = entry.isIntersecting
      update()
    })
    warm.observe(el)
    io.observe(el)
    motion.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      warm.disconnect()
      io.disconnect()
      motion.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const profile = view && studioProfile(url)
  const moving = visible && !(view && reduced)

  return (
    <div ref={wrapRef} style={{ width: '100%', height: '100%' }}>
      {activated && (
        <Canvas
          style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
          scene={view ? { environment: studioMap() } : undefined}
          onCreated={({ gl }) => {
            if (!profile) return
            gl.toneMapping = NeutralToneMapping
            gl.toneMappingExposure = profile.exposure ?? 1
          }}
          camera={view ? { position: [0, 0, 1000], far: 2000 } : { position: [0, 0, 5], fov: 45 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          dpr={[1, profile ? profile.dpr ?? 1.25 : 1.5]}
          orthographic={Boolean(view)}
          frameloop={moving ? 'always' : view ? 'demand' : 'never'}
        >
          {!view && <OrbitControls
            makeDefault
            autoRotate
            autoRotateSpeed={2}
            enableZoom={false}
            enablePan={false}
            enableRotate={false}
          />}
          {!view && <PauseOnScroll />}

          <Suspense fallback={null}>
            {view ? (
              <StudioProduct url={url} rotation={rotation} view={view} moving={moving} profile={profile} onReady={onReady} />
            ) : (
              <>
                <Bounds fit clip margin={1.4}>
                  <Model url={url} rotation={rotation} />
                </Bounds>
                <Environment preset="city" />
              </>
            )}
          </Suspense>
        </Canvas>
      )}
    </div>
  )
}
