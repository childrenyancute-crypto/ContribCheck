// File boundary only. Use the same compiled checker as the offline page.
import {readFileSync} from 'node:fs';
import {checkContributions} from '../_build/js/debug/build/cli/cli.js';
const args = process.argv.slice(2);
const plain = args.includes('--statement');
const files = args.filter(s => s !== '--statement');
if (args.includes('--help') || files.length > 1 || files.some(s=>s.startsWith('-') && s !== '-')) {
  console.error('Usage: node cli/check.mjs [--statement] [table.csv | -]');
  process.exit(args.includes('--help') ? 0 : 2);
}
try {
  const bytes = readFileSync(files.length && files[0] !== '-' ? files[0] : 0);
  const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  const report = JSON.parse(checkContributions(text));
  const invalid = report.issues.some(i => i.severity === 'error');
  if (plain) {
    for (const i of report.issues) console.error([i.line,i.severity,i.code,i.detail].join('\t'));
    if (!invalid) console.log(report.statement);
  } else console.log(JSON.stringify(report,null,2));
  if (invalid) process.exitCode = 1;
} catch (err) {
  console.error(err.message);
  process.exitCode = 2;
}
