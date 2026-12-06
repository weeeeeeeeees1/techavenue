'use client' // Los error boundaries deben ser Client Components

import { useEffect } from 'react'

export default function Error({ error, retry }) {
  useEffect(() => {
    // Deja rastro en la consola del servidor/cliente para diagnóstico.
    console.error(error)
  }, [error])

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      fontFamily: 'sans-serif',
      gap: '16px',
      padding: '24px',
      textAlign: 'center'
    }}>
      <h1 style={{ fontSize: '56px', fontWeight: 800, margin: 0 }}>Algo salió mal</h1>
      <p style={{ color: '#6b6b6b', maxWidth: 420 }}>
        Ocurrió un error inesperado. Podés intentar de nuevo o volver al inicio.
      </p>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          onClick={() => retry()}
          style={{
            background: '#0d0d0d',
            color: '#fff',
            padding: '12px 24px',
            borderRadius: '5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Intentar de nuevo
        </button>
        <a href="/" style={{
          background: '#ebebeb',
          color: '#0d0d0d',
          padding: '12px 24px',
          borderRadius: '5px',
          textDecoration: 'none',
          fontWeight: 600
        }}>
          Volver al inicio
        </a>
      </div>
    </div>
  )
}
