import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()], base: './', build: { outDir: 'dist', target: 'es2020' },
  /* O onnxruntime-web acha o próprio .wasm ao lado do JS dele. Pré-empacotado, o JS
     iria para node_modules/.vite/deps e o .wasm não. No build o .wasm vira arquivo do app. */
  optimizeDeps: { exclude: ['onnxruntime-web', 'onnxruntime-web/wasm'] }
})
