import {build} from 'esbuild';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
await mkdir('.cache',{recursive:true});
await build({entryPoints:['tests/survival.test.ts'],outfile:'.cache/survival.test.mjs',bundle:true,platform:'node',format:'esm',logLevel:'warning'});
// Long colonies take a while, so run the independent checks side by side.
const parts=3;
const codes=await Promise.all(Array.from({length:parts},(_,part)=>new Promise(resolve=>{
 spawn(process.execPath,['.cache/survival.test.mjs'],{stdio:'inherit',env:{...process.env,SURVIVAL_PART:`${part}/${parts}`}}).on('close',resolve);
})));
if(codes.some(code=>code!==0))process.exit(1);
