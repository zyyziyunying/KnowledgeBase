const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, readdirSync, statSync} = require('node:fs');
const {join, dirname, resolve} = require('node:path');
const {runInNewContext} = require('node:vm');

const root = join(__dirname, '../knowledge/game');
const data = readFileSync(join(root, 'gallery-data.js'), 'utf8');
const {gallery, sourceFiles, evidenceFile} = runInNewContext(data + '\n({gallery, sourceFiles, evidenceFile})');

test('Shader、场景设计、场景美术与天气页面各登记一次，预览图与条目一一对应', () => {
  const pages = ['shaders', 'scene-design', 'scene-art', 'weather'].flatMap(topic =>
    readdirSync(join(root, topic), {recursive:true})
      .filter(file => file.endsWith('.html') && !file.startsWith('vendor/'))
      .map(file => join(topic, file)));
  assert.deepEqual(Array.from(gallery, item => item.page).sort(), pages.sort());
  assert.deepEqual(Array.from(gallery, item => item.id + '.webp').sort(),
    readdirSync(join(root, 'previews')).filter(file => file.endsWith('.webp')).sort());
});

test('场景美术筛选只收录本专题实验，长椅对照和积雪遮挡分别可查', () => {
  const art = gallery.filter(item => item.tags.includes('场景美术'));
  assert.deepEqual(Array.from(art, item => item.page).sort(),
    Array.from(gallery.filter(item => item.page.startsWith('scene-art/')), item => item.page).sort());
  assert.equal(gallery.find(item => item.id === 'bench')?.page, 'weather/accumulation/积雪遮挡实验.html');
  for (const item of art) {
    assert.ok(item.test && item.evidence, item.id);
    const preview = readFileSync(join(root, 'previews', item.id + '.webp'));
    assert.equal(preview.toString('ascii',8,12), 'WEBP', item.id);
  }
});

test('每项都能打开讲义、源码、测试与证据，清单指回对应事实源', () => {
  for (const item of gallery) {
    const evidence = evidenceFile(item);
    for (const path of [item.doc, evidence, ...sourceFiles(item)]) {
      const [file, section] = path.split('#');
      const full = resolve(root, file);
      assert.ok(statSync(full).isFile(), path);
      if (section) {
        const headings = [...readFileSync(full,'utf8').matchAll(/^#{1,6} (.+)$/gm)];
        assert.ok(headings.some(m => m[1].trim().replaceAll(' ', '-') === section), path);
      }
    }
    if (item.evidence) {
      const file = resolve(root, evidence);
      const manifest = JSON.parse(readFileSync(file,'utf8'));
      const target = item.reference ? item.page : item.doc.split('#')[0];
      assert.equal(resolve(dirname(file), manifest.topic_document), resolve(root, target));
    }
  }
});
