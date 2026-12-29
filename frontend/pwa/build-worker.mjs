import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'

export function appWorker({ maxBytes }) {
  let config

  return {
    name: 'liquiverde-app-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(resolved) {
      config = resolved
    },
    async writeBundle() {
      if (!config.isProduction || !config.build.write) return

      const output = resolve(config.root, config.build.outDir)
      const files = (await readdir(output, { recursive: true, withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => relative(output, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .filter((file) => file !== 'sw.js' && !file.endsWith('.map') && !/^api(\/|$)/.test(file))
        .sort()

      const template = await readFile(resolve(config.root, 'pwa/worker.js'), 'utf8')
      const manifest = JSON.parse(await readFile(join(output, 'manifest.webmanifest'), 'utf8'))
      for (const path of ['index.html', ...manifest.icons.map(({ src }) => src.slice(1))]) {
        if (!files.includes(path)) throw new Error('Required PWA file missing from build: ' + path)
      }

      let bytes = 0
      const assets = []
      for (const file of files) {
        const content = await readFile(join(output, file))
        bytes += content.length
        const path = '/' + file.split('/').map(encodeURIComponent).join('/')
        assets.push({
          path,
          integrity: 'sha256-' + createHash('sha256').update(content).digest('base64'),
        })
      }
      if (bytes > maxBytes) {
        throw new Error('PWA precache is ' + bytes + ' bytes, exceeding its limit of ' + maxBytes)
      }

      // Include the worker implementation so its changes also get a distinct cache.
      const revision = createHash('sha256')
        .update(template)
        .update(JSON.stringify(assets))
        .digest('hex')
      const precache = JSON.stringify({ revision, assets })
      await writeFile(
        join(output, 'sw.js'),
        'const precache = ' + precache + '\n' + template,
        'utf8',
      )
      config.logger.info('PWA precache: ' + assets.length + ' files, ' + bytes + ' bytes')
    },
  }
}
