// Produce a portable local document, retaining the notices for bundled code.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext, Script } from 'node:vm';
import { strict as assert } from 'node:assert';

const root = fileURLToPath(new URL('../', import.meta.url));
const core = join(process.env.MOON_HOME || join(homedir(), '.moon'), 'lib', 'core');
const read = path => readFileSync(path, 'utf8');
const studio=read(join(root,'web/model.mjs')).replace('export function makeModel','function makeModel')+'\n'+read(join(root,'web/studio.js'));
assert.ok(!studio.toLowerCase().includes('</script'));
const template = read(join(root,'web/template.html'))
  .replace('<title>ContribCheck · 作者贡献声明校验</title>','<title>ContribCheck · 署名与贡献协作</title><meta id="invitation" content="">')
  .replace('</head>',()=>'<style>'+read(join(root,'web/studio.css'))+'</style></head>')
  .replace('<main id="contrib-app">','<main id="studio"></main><dialog id="popup"></dialog><div id="toast" hidden role="status"></div><main id="contrib-app" hidden>')
  .replace('</body>',()=>'<script>\n'+studio+'\n</script></body>');
const source = read(join(root,'_build/js/debug/build/cli/cli.js'));
const notice = [read(join(root,'LICENSE')),read(join(core,'LICENSE')),read(join(core,'NOTICE'))].join('\n');
const marker = '<!--CONTRIB_ENGINE-->';
assert.equal(template.split(marker).length, 2);
// Build only the explicitly exported browser API. Fail early if a linked
// package is missing, even when its screen isn't the initial tab.
const browserApi = new Set([
  'checkContributions', 'compareDrafts', 'evaluateOrder', 'renderTex',
  'localizeMessage', 'checkerView', 'reviewView', 'uiAction', 'projectCommand', 'ownerView',
]);
const engine = source.replace(/^\s*\/\/# sourceMappingURL=.*$/gm,'')
  .replace(/export\s*\{([^}]*)\}/, (_, declarations) => declarations.split(',').map(pair=>{
    const [local,external]=pair.trim().split(/\s+as\s+/);
    assert.ok(/^[\w$]+$/.test(local));
    assert.ok(browserApi.has(external), 'Unexpected MoonBit export: '+external);
    return 'window.'+external+' = '+local+';';
  }).join('\n')).replace(/<\/script/ig,'<\\/script');
const bundle = '(function(){\n'+engine+'\n})();';
const context = {window:{}};
runInNewContext(bundle,context);
for(const name of browserApi) assert.equal(typeof context.window[name], 'function', name);
const inspect = path => JSON.parse(context.window.checkContributions(read(join(root,path))));
assert.equal(inspect('examples/team.csv').people.length,3);
assert.equal(inspect('examples/review.csv').statement,'');
const changes = JSON.parse(context.window.compareDrafts(
  read(join(root,'examples/team.csv')),read(join(root,'examples/revision.csv'))
));
assert.equal(changes.valid,true);
assert.deepEqual(changes.added,['p4']);
assert.equal(changes.order_changed,true);
assert.deepEqual(changes.changed[0].roles_removed,['Software']);
const escapeText = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const html = template.replace(marker,()=>'<script>\n'+bundle+'\n</script>\n<template id="third-party-licenses">'+escapeText(notice)+'</template>');
assert.ok(!html.includes(root));
assert.ok(!/src="https?:|sourceMappingURL=/.test(html));
assert.ok(html.includes("connect-src 'none'"));
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length,3);
for (const [,script] of scripts) new Script(script);
const output = join(root,'_build','ContribCheck.html');
mkdirSync(join(root,'_build'),{recursive:true});
writeFileSync(output,html);
console.log('Built and checked _build/ContribCheck.html');

const service = html.replace('</head>','<meta id="online-mode"></head>').replace("connect-src 'none'","connect-src 'self'");
writeFileSync(join(root,'_build','ContribCheck-online.html'),service);

// No owner code, project library or export engine on the temporary public host.
const guest=read(join(root,'web/guest.html'));
new Script(guest.split('<script>')[1].split('</script>')[0]);
writeFileSync(join(root,'_build','ContribCheck-guest.html'),guest);
