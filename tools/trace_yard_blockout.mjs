// Rebuild the three maps with a pinned HD-2D World Builder checkout. No downloads.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const sample = fileURLToPath(new URL('../evidence/game/ai-game-development/yard-blockout/', import.meta.url))
const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const manifest = json(join(sample, 'manifest.json'))
assert(process.argv[2], 'Usage: node tools/trace_yard_blockout.mjs <upstream repository root>')
const root = resolve(process.argv[2])
const skill = join(root, 'skills/hd2d-world-builder')
for (const src of manifest.sources) {
  assert.equal(hash(readFileSync(join(root, src.path))), src.sha256, src.path)
}
const { prepare, check, move, stand } = await import(pathToFileURL(join(skill, 'scripts/world.mjs')))
const work = mkdtempSync(join(tmpdir(), 'yard-blockout-'))
console.log(process.version, work)
const cli = (file, ...args) => execFileSync(process.execPath, [join(skill, 'scripts', file), ...args],
  { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const outputs = ['blockout.glb', 'hd2d_light.gd', 'index.html', 'preview.gd', 'preview.tscn',
  'project.godot', 'routes.json', 'walk-data.json', 'world.json']
const pack = html => html.replace('<!doctype html>', () =>
  '<!doctype html>\n<!--\n' + read(join(root, 'LICENSE')) + '-->').replace(/[ \t]+$/gm, '')

function build(name, dir) {
  const input = join(dir, 'world.json')
  const paths = json(join(dir, 'routes.json'))
  const w = prepare(json(input))
  const report = check(w, paths)
  assert(report.passedSegments > 0 && report.blockedAsExpected > 0)
  cli('check-world.mjs', input)
  const first = join(work, name)
  const second = join(work, name + '-repeat')
  for (const out of [first, second]) {
    cli('blockout.mjs', input, out)
    assert.deepEqual(readdirSync(out).sort(), outputs)
  }
  for (const file of outputs) {
    assert(readFileSync(join(first, file)).equals(readFileSync(join(second, file))), name + '/' + file)
  }
  assert.deepEqual(json(join(first, 'walk-data.json')), w)
  assert.deepEqual(json(join(first, 'routes.json')), paths)
  const glb = readFileSync(join(first, 'blockout.glb'))
  assert.equal(glb.toString('ascii', 0, 4), 'glTF')
  assert.equal(glb.readUInt32LE(4), 2)
  assert.equal(glb.readUInt32LE(8), glb.length)
  const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
  const html = read(join(first, 'index.html'))
  const payload = JSON.parse(html.match(/id="payload">(.+?)<\/script>/s)[1])
  assert.deepEqual(payload.w, w)
  assert.deepEqual(payload.paths, paths)
  assert.deepEqual(model.meshes.map(m => m.name), payload.parts.map(p => p.name))
  if (name === 'yard') {
    writeFileSync(join(work, 'preview.html'), pack(html))
    assert.equal(hash(pack(html)), hash(readFileSync(join(sample, 'index.html'))))
    assert.equal(hash(glb), hash(readFileSync(join(sample, 'blockout.glb'))))
  }
  console.log(name, { ...report, meshes: model.meshes.length, identicalFiles: outputs.length })
}

for (const name of ['grove', 'terraces']) build(name, join(skill, 'examples', name))
build('yard', sample)
const raw = json(join(sample, 'world.json'))
const paths = json(join(sample, 'routes.json'))
const w = prepare(raw)
const [top, under, door, pond, edge] = paths
const spawn = raw.spots[0].slice(1)
for (const route of [top, under]) {
  assert.deepEqual(route[0], spawn)
  assert.deepEqual(route.at(-1), spawn)
}
for (const [, ...spot] of raw.spots) {
  assert([top, under].some(route => route.some(pt => pt.every((x, i) => x === spot[i]))))
}
const expectFailure = (label, fn, pattern) => assert.throws(fn, error => {
  console.log(label, error.message)
  return pattern.test(error.message)
})

// The CLI can succeed when the author forgets to supply any walking tests.
const lone = join(work, 'alone.json')
writeFileSync(lone, JSON.stringify(raw))
const noPaths = cli('check-world.mjs', lone)
assert.match(noPaths, /passedSegments: 0/)
console.log('missing routes', noPaths.trim())

const isolated = prepare({...raw, floors: raw.floors.filter(f => f.name !== '西阶')})
const shortTop = [[-.6,-1,1.08], [.6,-1,1.08]]
console.log('isolated deck, local tests', check(isolated, [shortTop, under, door, pond, edge]))
expectFailure('isolated deck, from gate', () => check(isolated, paths), /expected height 1.08/)
expectFailure('tall body', () => check(prepare({...raw, player:{...raw.player, height:1.1}}), paths),
  /避雨处 cannot stand/)

// Keep the posts, named stops and route heights aligned with a taller deck.
const raised = structuredClone(raw)
raised.floors.find(f => f.name === '木台').y = 1.38
for (const post of raised.solids.filter(b => b.name?.endsWith('柱'))) post.top = 1.23
raised.spots.find(s => s[0] === '晒台')[3] = 1.38
const raisedPaths = structuredClone(paths)
for (const point of raisedPaths.flat()) if (point[2] === 1.08) point[2] = 1.38
expectFailure('old ramp', () => check(prepare(raised), raisedPaths), /route 1 point 4 .*blocked/)
raised.floors.find(f => f.name === '西阶').end = 1.38
console.log('aligned ramp', check(prepare(raised), raisedPaths))

const barrier = {x:-.4, X:.4, z:1.8, Z:2.2, y:0, top:.6}
const blocked = prepare({...raw, solids:[...raw.solids, barrier]})
expectFailure('blocked shortcut', () => check(blocked, paths), /route 2 point 2 .*blocked/)
const detour = [spawn, [1,3,0], [1,1,0], ...under.slice(1,-1), [1,1,0], [1,3,0], spawn]
console.log('detour', check(blocked, [top, detour, door, pond, edge, [spawn,[0,-1,0,false]]]))

// A blocked segment can stop too early. Guard the approach before probing the wall.
const early = prepare({...raw, solids:[...raw.solids, {x:4.7,X:5.3,z:-1.7,Z:-1.6,y:0,top:.5}]})
const loose = paths.map(route => route.at(-1)[3] === false
  ? [...route.slice(0,-2), route.at(-1)] : route)
const oldReport = check(w, loose)
console.log('before adding approach points', oldReport)
assert.equal(check(early, loose).blockedAsExpected, oldReport.blockedAsExpected)
expectFailure('premature stop', () => check(early, paths), /route 3 point 2 .*blocked/)

// Drive the same axis-aligned routes via the manual movement function without resetting at bends.
for (const fps of [15, 30, 60, 120]) {
  let bends = 0
  for (const path of [top, under]) {
    let p = stand(w, ...spawn)
    for (const [x,z,y] of path.slice(1)) {
      const dx = x-p.x, dz = z-p.z
      const n = Math.ceil(Math.hypot(dx,dz) / (4.5/fps))
      for (let i=0; i<n; i++) p = move(w, p, dx/n, dz/n)
      assert(Math.hypot(p.x-x,p.z-z,p.y-y) < 1e-6)
      bends++
    }
  }
  console.log('manual move', fps, 'Hz', bends, 'endpoints')
}
