import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'LIFE_OS_')
  const proxy = { '/api': { target: env.LIFE_OS_API_PROXY || 'http://localhost:4000', changeOrigin: true } }
  return { plugins: [react()], server: { proxy }, preview: { proxy } }
})