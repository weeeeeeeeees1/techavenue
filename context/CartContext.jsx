'use client'
import { createContext, useContext, useState, useEffect } from 'react'

const CartContext = createContext()
const loadingCart = []

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadingCart)

  useEffect(() => {
    let initial = []
    try {
      const guardado = localStorage.getItem('carrito')
      if (guardado) {
        const parsed = JSON.parse(guardado)
        if (Array.isArray(parsed)) initial = parsed
      }
    } catch {
      // localStorage corrupto o JSON inválido: no debe tumbar toda la app.
      // Descartamos el carrito guardado y seguimos con uno vacío.
      try { localStorage.removeItem('carrito') } catch {}
    }
    // Read browser storage after hydration, before allowing persistence.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(initial)
  }, [])

  useEffect(() => {
    if (items === loadingCart) return
    try { localStorage.setItem('carrito', JSON.stringify(items)) } catch { /* Carrito en memoria */ }
  }, [items])

  const agregar = (producto) => {
    setItems(prev => {
      const existe = prev.find(p => p.id === producto.id)
      if (producto.stock <= 0 || (existe && existe.cantidad >= producto.stock)) return prev
      if (existe) {
        return prev.map(p => p.id === producto.id ? { ...p, stock: producto.stock, cantidad: p.cantidad + 1 } : p)
      }
      return [...prev, { ...producto, cantidad: 1 }]
    })
  }

  const eliminar = (id) => setItems(prev => prev.filter(p => p.id !== id))

  const cambiarCantidad = (id, delta) => {
    setItems(prev => prev.map(p => {
      if (p.id !== id || (delta > 0 && p.cantidad >= p.stock)) return p
      return { ...p, cantidad: Math.max(1, p.cantidad + delta) }
    }))
  }

  const actualizarPrecios = productos => {
    const porId = new Map(productos.map(p => [Number(p.id), p]))
    setItems(prev => prev.map(item => {
      const nuevo = porId.get(Number(item.id))
      return nuevo ? { ...item, precio: nuevo.precio, stock: nuevo.stock } : item
    }))
  }

  const vaciar = () => setItems([])

  const total = items.reduce((acc, p) => acc + p.precio * p.cantidad, 0)
  const cantidad = items.reduce((acc, p) => acc + p.cantidad, 0)

  return (
    <CartContext.Provider value={{ items, agregar, eliminar, cambiarCantidad, actualizarPrecios, vaciar, total, cantidad }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCarrito() {
  return useContext(CartContext)
}
