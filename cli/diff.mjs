import {readFileSync} from 'node:fs';
import {compareDrafts} from '../_build/js/debug/build/cli/cli.js';

const args=process.argv.slice(2);
if(args.length!==2 || args.includes('--help')){
  console.error('Usage: node cli/diff.mjs before.csv after.csv');
  process.exit(args.includes('--help') ? 0 : 2);
}
try {
  const [before,after]=args.map(file=>new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(file)));
  const comparison=JSON.parse(compareDrafts(before,after));
  console.log(JSON.stringify(comparison,null,2));
  if(!comparison.valid) process.exitCode=1;
} catch(err) {
  console.error(err.message);
  process.exitCode=2;
}
