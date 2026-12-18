import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
export default defineConfig({ plugins: [react(), viteSingleFile()], base: './', define: { 'import.meta.env.VITE_DEMO': JSON.stringify('sim') }, build: { outDir: 'preview', assetsInlineLimit: 100000000 } })
