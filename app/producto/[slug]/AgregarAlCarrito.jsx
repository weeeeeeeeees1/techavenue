'use client'
import { useState } from 'react'
import { useCarrito } from '@/context/CartContext'
import { useToast } from '@/components/Toast'

// Isla cliente: el único trozo interactivo de la página de producto (el resto se
// renderiza en el servidor). Recibe el producto ya cargado como prop.
export default function AgregarAlCarrito({ producto }) {
  const { agregar, items } = useCarrito()
  const cantidad = items.find(item => item.id === producto.id)?.cantidad ?? 0
  const limite = cantidad >= producto.stock
  const { mostrar } = useToast()
  const [agregado, setAgregado] = useState(false)

  const handleAgregar = () => {
    agregar(producto)
    mostrar(`${producto.nombre} agregado al carrito`)
    setAgregado(true)
    setTimeout(() => setAgregado(false), 2200)
  }

  return (
    <button
      onClick={handleAgregar}
      disabled={limite || agregado}
      className="store-action full"
      data-added={agregado}
      style={{ marginBottom: 12 }}
    >
      {agregado ? '+ Agregado al carrito' : producto.stock <= 0 ? 'Agotado' : limite ? 'Máximo disponible en el carrito' : 'Agregar al carrito'}
    </button>
  )
}
