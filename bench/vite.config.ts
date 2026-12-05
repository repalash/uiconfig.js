import path from 'path'
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
    root: __dirname,
    plugins: [react()],
    resolve: {alias: {'@': path.resolve(__dirname, '../packages/uiconfig-shadcn/src')}},
    build: {outDir: process.env.BENCH_OUT || 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022', minify: process.env.BENCH_MINIFY !== '0'},
    preview: {port: 4719},
})
