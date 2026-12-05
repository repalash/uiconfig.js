import {defineConfig} from 'vite'
import dts from 'vite-plugin-dts'
import {fixDtsImports} from 'dts-js-extensions'
import packageJson from './package.json'
import {externalDeps} from '../../scripts/external-deps.mjs'

// `vite build`: the ESM bundle (dist/index.mjs) with the dependencies external, and the declarations
export default defineConfig({
    build: {
        sourcemap: true,
        minify: false,
        lib: {entry: 'src/index.ts', formats: ['es'], fileName: () => 'index.mjs'},
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {external: externalDeps(packageJson)},
    },
    plugins: [dts({tsconfigPath: './tsconfig.json', afterBuild: fixDtsImports})],
    test: {
        include: ['tests/**/*.test.ts'],
        environment: 'happy-dom',
        // the dispose test checks with a garbage collection that nothing keeps a disposed panel
        execArgv: ['--expose-gc'],
    },
})
