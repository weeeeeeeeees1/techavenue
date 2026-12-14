'use client'
import { useEffect, useState } from 'react'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { CATEGORIAS } from '@/lib/categorias'

const CategoryModel = dynamic(() => import('./CategoryModel'), { ssr: false })

function Arrow() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  )
}

function CategoryVisual({ cat, hovered }) {
  const [active, setActive] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!hovered) return
    // Ignore the pointer crossing cards during scrolling.
    const timer = setTimeout(() => setActive(true), 400)
    return () => {
      clearTimeout(timer)
      setActive(false)
      setReady(false)
    }
  }, [hovered])

  return (
    <div className="category-visual" aria-hidden="true">
      <Image fill unoptimized src={`/categories/${cat.area}.webp`} alt="" hidden={ready} />
      {active && hovered && (
        <CategoryModel url={cat.model} rotation={cat.rotation} view={cat.view} onReady={setReady} />
      )}
    </div>
  )
}

export default function CategoriesGrid() {
  const [hover, setHover] = useState(null)
  return (
    <section className="categories-section" aria-labelledby="categories-title">
      <header className="categories-heading">
        <div>
          <h2 className="section-title" id="categories-title">Explorar Categorías</h2>
          <p>Todo el hardware, periféricos y tecnología para tu setup, en un solo lugar.</p>
        </div>
        <Link href="/productos" className="store-action">Ver todo el catálogo</Link>
      </header>
      <div className="categories-grid">
        {CATEGORIAS.map(cat => (
          <Link href={cat.href} className="category-card" key={cat.href}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse' && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
                setHover(cat.area)
              }
            }}
            onPointerLeave={() => setHover(null)}
            style={{ gridArea: cat.area }}>
            <CategoryVisual cat={cat} hovered={hover === cat.area} />
            <div className="category-caption">
              <div>
                <h3>{cat.label}</h3>
                {cat.area === 'gpu' && <p>Rendimiento para gaming, creación y más.</p>}
              </div>
              <span><Arrow /></span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
