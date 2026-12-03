import type { CapacitorConfig } from '@capacitor/cli'

// Para probar contra un backend local por http (ver README): CAP_DEV=1 pnpm cap sync
const devHttp = process.env.CAP_DEV === '1'

const config: CapacitorConfig = {
  appId: 'com.eventmanager.app',
  appName: 'EventApp',
  webDir: 'dist',
  android: {
    // En producción todo va por https: no se mezcla contenido inseguro.
    allowMixedContent: devHttp
  },
  plugins: {
    SplashScreen: {
      // La oculta la app cuando terminó de revisar la sesión (sin parpadeo de spinner).
      launchAutoHide: false,
      backgroundColor: '#1e1b4b',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false
    },
    Keyboard: {
      // La vista se achica con el teclado: el campo activo queda a la vista.
      resize: 'native',
      resizeOnFullScreen: true
    },
    StatusBar: {
      overlaysWebView: false
    }
  }
}

export default config
