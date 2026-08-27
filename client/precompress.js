/**
 * Precompress generated client assets.
 *
 * Walks client/dist after `nuxt generate` and writes .br (brotli) and .gz
 * (gzip) siblings for compressible text assets. The server serves these
 * siblings with the matching Content-Encoding so clients download a fraction
 * of the bytes without any runtime compression cost.
 */
const fs = require('fs')
const zlib = require('zlib')
const Path = require('path')

const DIST_DIR = Path.join(__dirname, 'dist')
const COMPRESSIBLE = /\.(js|mjs|css|html|json|svg|txt|xml|map|webmanifest|wasm)$/
const MIN_SIZE = 1024

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = Path.join(dir, entry.name)
    if (entry.isDirectory()) walk(fullPath, files)
    else files.push(fullPath)
  }
  return files
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error(`[precompress] dist dir not found at ${DIST_DIR}`)
    process.exit(1)
  }
  const files = walk(DIST_DIR).filter((f) => COMPRESSIBLE.test(f))
  let count = 0
  let inputBytes = 0
  let brotliBytes = 0
  for (const file of files) {
    const source = fs.readFileSync(file)
    if (source.length < MIN_SIZE) continue
    const brotli = zlib.brotliCompressSync(source, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: zlib.constants.BROTLI_MAX_QUALITY,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: source.length
      }
    })
    const gzip = zlib.gzipSync(source, { level: zlib.constants.Z_BEST_COMPRESSION })
    if (brotli.length < source.length) fs.writeFileSync(file + '.br', brotli)
    if (gzip.length < source.length) fs.writeFileSync(file + '.gz', gzip)
    count++
    inputBytes += source.length
    brotliBytes += brotli.length
  }
  console.log(`[precompress] compressed ${count} files: ${(inputBytes / 1024 / 1024).toFixed(1)}MB -> ${(brotliBytes / 1024 / 1024).toFixed(1)}MB brotli`)
}

main()
