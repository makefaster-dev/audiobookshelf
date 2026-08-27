const express = require('express')
const Path = require('path')
const fs = require('fs')

const COMPRESSIBLE = /\.(js|mjs|css|html|json|svg|txt|xml|map|webmanifest|wasm)$/

/**
 * Static middleware that prefers precompressed siblings.
 *
 * When a request accepts br/gzip and a `<file>.br` / `<file>.gz` sibling
 * exists next to the requested file, serve the sibling with the matching
 * Content-Encoding and the original file's Content-Type. Falls through to
 * plain express.static otherwise, which keeps ETag/Last-Modified/range
 * handling identical to before.
 *
 * @param {string} root static root directory
 * @param {import('serve-static').ServeStaticOptions} [options] passed to express.static
 * @returns {import('express').RequestHandler}
 */
module.exports = function compressedStatic(root, options = {}) {
  const staticMiddleware = express.static(root, options)

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return staticMiddleware(req, res, next)

    let urlPath
    try {
      urlPath = decodeURIComponent(req.path)
    } catch (e) {
      return staticMiddleware(req, res, next)
    }
    if (urlPath.endsWith('/')) urlPath += 'index.html'
    if (!COMPRESSIBLE.test(urlPath)) return staticMiddleware(req, res, next)

    const acceptEncoding = req.headers['accept-encoding'] || ''
    const candidates = []
    if (/\bbr\b/.test(acceptEncoding)) candidates.push({ encoding: 'br', extension: '.br' })
    if (/\bgzip\b/.test(acceptEncoding)) candidates.push({ encoding: 'gzip', extension: '.gz' })

    for (const { encoding, extension } of candidates) {
      const siblingPath = Path.join(root, urlPath + extension)
      // Path.join normalizes away any traversal; make sure we stayed under root
      if (!siblingPath.startsWith(Path.resolve(root) + Path.sep)) break
      if (fs.existsSync(siblingPath)) {
        res.setHeader('Content-Encoding', encoding)
        res.setHeader('Vary', 'Accept-Encoding')
        // Set the original file's type now: express.static only sets
        // Content-Type when the response does not have one yet.
        res.type(Path.extname(urlPath))
        req.url = encodeURI(urlPath + extension)
        break
      }
    }
    return staticMiddleware(req, res, next)
  }
}
