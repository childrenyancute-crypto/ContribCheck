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
const template = read(join(root,'web/template.html'));
const source = read(join(root,'_build/js/debug/build/cli/cli.js'));
const notice = [read(join(root,'LICENSE')),read(join(core,'LICENSE')),read(join(core,'NOTICE'))].join('\n');
const marker = '<!--CONTRIB_ENGINE-->';
assert.equal(template.split(marker).length, 2);
const engine = source.replace(/^\s*\/\/# sourceMappingURL=.*$/gm,'')
  .replace(/export\s*\{([^}]*)\}/, (_, declarations) => declarations.split(',').map(pair=>{
    const [local,external]=pair.trim().split(/\s+as\s+/);
    assert.ok(/^[\w$]+$/.test(local));
    assert.ok(['checkContributions','compareDrafts'].includes(external));
    return 'window.'+external+' = '+local+';';
  }).join('\n')).replace(/<\/script/ig,'<\\/script');
const bundle = '(function(){\n'+engine+'\n})();';
const context = {window:{}};
runInNewContext(bundle,context);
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
assert.equal(scripts.length,2);
for (const [,script] of scripts) new Script(script);
const output = join(root,'_build','ContribCheck.html');
mkdirSync(join(root,'_build'),{recursive:true});
writeFileSync(output,html);
console.log('Built and checked _build/ContribCheck.html');
