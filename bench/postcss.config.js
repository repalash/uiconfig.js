import path from 'path'
import {fileURLToPath} from 'url'
import tailwind from 'tailwindcss'
import loadConfig from 'tailwindcss/loadConfig.js'
const dir = path.dirname(fileURLToPath(import.meta.url))
const shad = path.resolve(dir, '../packages/uiconfig-shadcn')
const base = loadConfig(shad + '/tailwind.config.js')
export default {plugins: [tailwind({...base, content: [shad + '/src/**/*.{ts,tsx}', path.resolve(dir, '../packages/uiconfig-react/src') + '/**/*.{ts,tsx}']})]}
