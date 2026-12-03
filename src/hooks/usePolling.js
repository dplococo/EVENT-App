import { useEffect, useRef } from 'react'

/**
 * Ejecuta `callback` de inmediato y luego cada `intervalMs`, hasta que el
 * componente se desmonte o cambien `deps`. Con la app en segundo plano no
 * consulta (ahorra batería y datos) y al volver actualiza en el acto.
 */
export const usePolling = (callback, intervalMs, deps = []) => {
  const cb = useRef(callback)
  cb.current = callback

  useEffect(() => {
    const run = () => { if (document.visibilityState !== 'hidden') cb.current() }
    run()
    const timer = setInterval(run, intervalMs)
    const onVisible = () => { if (document.visibilityState === 'visible') cb.current() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', run)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', run)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
