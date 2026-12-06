import path from 'path'
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import solid from 'vite-plugin-solid'
export default defineConfig({
    root: __dirname,
    plugins: [react({exclude: /baselines\/solid\//}), solid({include: /baselines\/solid\//})],
    // Blueprint skips its dev-only prop validation only when a global NODE_ENV is "production" (its isNodeEnv reads the
    // bare identifier, not process.env); without it every NumericInput update runs the slow locale checks
    define: process.env.BENCH_BP_NODE_ENV === '0' ? {} : {NODE_ENV: JSON.stringify('production')},
    resolve: {alias: {'@': path.resolve(__dirname, '../packages/uiconfig-shadcn/src')}},
    build: {outDir: process.env.BENCH_OUT || 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022', minify: process.env.BENCH_MINIFY !== '0'},
    preview: {port: 4719},
})
