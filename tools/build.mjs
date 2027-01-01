// Bundles the whole game into one file that opens straight from disk.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const js = await build({ entryPoints: ['src/ui/main.ts'], bundle: true, minify: true, target: 'es2022', format: 'iife', write: false, logLevel: 'error' })
const html = readFileSync('src/ui/index.html', 'utf8')
  .replace('/*CSS*/', () => readFileSync('src/ui/style.css', 'utf8'))
  .replace('/*JS*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'))
mkdirSync('dist', { recursive: true })
writeFileSync('dist/machine.html', html)
console.log(`dist/machine.html ${(html.length / 1024).toFixed(0)} kB`)
