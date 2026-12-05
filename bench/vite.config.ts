import path from 'path'
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import solid from 'vite-plugin-solid'
export default defineConfig({
    root: __dirname,
    plugins: [react({exclude: /baselines\/solid\//}), solid({include: /baselines\/solid\//})],
    resolve: {alias: {'@': path.resolve(__dirname, '../packages/uiconfig-shadcn/src')}},
    build: {rollupOptions: {input: {main: path.resolve(__dirname, 'index.html'), screens: path.resolve(__dirname, 'screens.html')}}, outDir: process.env.BENCH_OUT || 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022', minify: process.env.BENCH_MINIFY !== '0'},
    preview: {port: 4719},
})
