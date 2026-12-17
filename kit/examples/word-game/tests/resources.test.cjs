const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
test('仅打包 18 个题目引用的图片和 36 个词音/拼读文件', () => {
  const resources = read('src/content/word-resources.json').resources;
  const manifest = read('src/content/audio-manifest.json');
  assert.equal(resources.length,18);
  assert.equal(Object.keys(manifest).length,36);
  const used = new Set();
  for (const item of resources) {
    assert.ok(fs.existsSync(path.join(root,'public',item.image)));
    for (const key of [item.audioKey,`spell:${item.word.toLowerCase()}`]) {
      assert.ok(manifest[key],key);
      const name = manifest[key].split('/').pop();
      assert.ok(fs.existsSync(path.join(root,'public/audio',name)));
      used.add(name);
    }
  }
  assert.deepEqual(fs.readdirSync(path.join(root,'public/audio')).sort(),[...used].sort());
  assert.equal(used.size,36);
  assert.equal(new Set(resources.map(x=>x.image)).size,18);
  assert.ok(read('app.json').permissions.includes('audio.read'), '自然播完查询需要 audio.read');
  assert.ok(read('app.json').permissions.includes('audio.play'));
  const permissions = read('app.json').permissions;
  assert.ok(!permissions.some(permission => permission.startsWith('arm.')));
  assert.deepEqual(permissions.filter(permission => permission.startsWith('storage.')),
    ['storage.read', 'storage.write']);
  assert.ok(read('r4.config.json').include.includes('app-i18n.js'));
});
