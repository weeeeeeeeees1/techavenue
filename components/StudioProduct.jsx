'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { AnimationMixer, Box3, Group, Vector3 } from 'three'

function prepare(source, rotation, view, profile, clips) {
  const model = source.clone()
  model.rotation.set(...rotation)
  const materials = new Set()
  model.traverse(mesh => {
    if (!mesh.isMesh) return
    const overrides = profile.surfaces[mesh.material.name]
    if (!overrides) return
    mesh.material = mesh.material.clone()
    mesh.material.setValues(overrides)
    materials.add(mesh.material)
  })
  const mixer = clips.length ? new AnimationMixer(model) : null
  for (const clip of clips) mixer.clipAction(clip).play()
  const pose = new Group()
  pose.rotation.set(...view)
  pose.add(model)
  const box = new Box3().setFromObject(pose, true)
  pose.position.sub(box.getCenter(new Vector3()))
  const size = box.getSize(new Vector3())
  // A full turn about world Y sweeps the XZ rectangle inside this circle.
  return { pose, mixer, materials, diameter: Math.hypot(size.x, size.z), height: size.y }
}

export default function StudioProduct({ url, rotation, view, moving, profile, onReady }) {

  const { scene, animations } = useGLTF(url)
  const product = useMemo(() => prepare(scene, rotation, view, profile, animations),
    [scene, rotation, view, profile, animations])
  const size = useThree(s => s.size)
  const pivot = useRef()
  useEffect(() => {
    const frame = requestAnimationFrame(() => onReady?.(true))
    return () => cancelAnimationFrame(frame)
  }, [onReady])
  const scale = profile.fill * Math.min(size.width / product.diameter, size.height / product.height)
  useEffect(() => () => product.materials.forEach(m => m.dispose()), [product])
  useFrame((_, dt) => {
    if (!moving) return
    const delta = Math.min(dt, .05)
    pivot.current.rotation.y += delta * Math.PI / 15
    product.mixer?.update(delta)
  })
  return <>
    <directionalLight position={[2, 4, 6]} intensity={.65} />
    <directionalLight position={[-4, 6, 4]} intensity={1.35} />
    <directionalLight position={[3, 2, -4]} intensity={2} />
    <group ref={pivot} scale={scale}>
      <primitive object={product.pose} />
    </group>
  </>
}
