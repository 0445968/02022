import {execFileSync,spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {dirname,join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const sourceRoot=fileURLToPath(new URL('../',import.meta.url));
const sharedRoots=['components/','hooks/','lib/','messages/','public/','types/'];
const sharedConfig=new Set(['package.json','package-lock.json','next.config.js','middleware.ts','tsconfig.json','tailwind.config.ts','postcss.config.js','components.json','eslint.config.mjs']);
export function validateOwnership(manifest,tracked){
 if(manifest.version!==1||!['shared','web','newsroom'].every(k=>Array.isArray(manifest[k])))throw Error('Invalid ownership manifest');
 const assigned=[...manifest.shared,...manifest.web,...manifest.newsroom];
 if(assigned.some(p=>typeof p!=='string'||!p.startsWith('app/')||p.includes('\\')||p.split('/').some(x=>x==='..'||x==='.'||!x)))throw Error('Unsafe app path');
 if(new Set(assigned).size!==assigned.length)throw Error('Duplicate route ownership');
 const actual=tracked.filter(p=>p.startsWith('app/')).sort();
 if(JSON.stringify(assigned.sort())!==JSON.stringify(actual))throw Error('Route inventory changed: explicitly classify every tracked app file');
 return manifest;
}
export function selectedPaths(surface,manifest,tracked){
 if(surface!=='web'&&surface!=='newsroom')throw Error('Expected web or newsroom');
 validateOwnership(manifest,tracked);
 const selected=new Set([...manifest.shared,...manifest[surface]]);
 return tracked.filter(p=>selected.has(p)||sharedConfig.has(p)||sharedRoots.some(prefix=>p.startsWith(prefix)));
}
export function materialize(surface,root=sourceRoot){
 if(surface!=='web'&&surface!=='newsroom')throw Error('Expected web or newsroom');
 const src=realpathSync(root);
 const destination=join(src,'apps',surface,'generated');
 if(existsSync(destination))throw Error('Generated candidate already exists; inspect and remove it manually before generating again.');
 const manifest=JSON.parse(readFileSync(join(src,'apps/route-ownership.json'),'utf8'));
 const tracked=execFileSync('git',['ls-files','-z','--cached'],{cwd:src,maxBuffer:16*1024*1024}).toString().split('\0').filter(Boolean);
 const selected=selectedPaths(surface,manifest,tracked);
 // Only tracked, allowlisted regular files. No local .env, Git metadata,
 // generated output, untracked secrets, symlinked sources or hosted calls.
 for(const p of selected){
  const from=join(src,p),rel=relative(src,realpathSync(from));
  if(rel!==p||isAbsolute(rel)||rel.startsWith('..')||!lstatSync(from).isFile())throw Error('Unsafe source path: '+p);
  if(p.split('/').some(n=>n.startsWith('.env')||n.endsWith('.pem')))throw Error('Secret-like file not allowed: '+p);
 }
 if(realpathSync(dirname(destination))!==dirname(destination))throw Error('Unsafe generated parent');
 mkdirSync(destination,{recursive:false});
 for(const p of selected){
  const to=join(destination,p);mkdirSync(dirname(to),{recursive:true});copyFileSync(join(src,p),to);
 }
 // Root route is a candidate-only adjustment; original app is unchanged.
 if(surface==='newsroom'){
  writeFileSync(join(destination,'app/page.tsx'),"import {redirect} from 'next/navigation';\nexport default function RootPage(){redirect('/newsroom');}\n");
  const mw=join(destination,'middleware.ts'),source=readFileSync(mw,'utf8'),anchor='  const pathname = request.nextUrl.pathname;';
  if(!source.includes(anchor))throw Error('Middleware anchor changed; review candidate root redirect');
  writeFileSync(mw,source.replace(anchor,anchor+"\n  if(pathname==='/'){const url=request.nextUrl.clone();url.pathname='/newsroom';const redirect=NextResponse.redirect(url);response.cookies.getAll().forEach(c=>redirect.cookies.set(c));return redirect;}"));
 }
 writeFileSync(join(destination,'ct58-generated.json'),JSON.stringify({surface,source:'tracked root source',releaseReady:false},null,2)+'\n');
 return destination;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [surface,action]=process.argv.slice(2);
 if(action&&action!=='--build')throw Error('Expected optional --build');
 if(process.env.VERCEL==='1')throw Error('CT58 candidate generation is local/CI only; no Vercel deployment authorized');
 const destination=materialize(surface);
 console.log('Candidate generated: '+relative(sourceRoot,destination));
 if(action==='--build'){
  const cli=join(sourceRoot,'node_modules/next/dist/bin/next');
  const result=spawnSync(process.execPath,[cli,'build','--webpack'],{cwd:destination,stdio:'inherit'});
  if(result.error)throw result.error;
  process.exitCode=result.status??1;
 }
}
