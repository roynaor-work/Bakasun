/** Reproduce locally using installed tools only. Run from any working directory. */
import {execFileSync} from 'node:child_process';
import {readdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),repo=path.resolve(root,'../../../..');
const node=(file,args=[],options={})=>execFileSync(process.execPath,[path.join(root,file),...args],{cwd:repo,stdio:'inherit',...options});
node('tools/prepare-fixtures.mjs');
const tests=readdirSync(path.join(root,'verification')).filter(name=>name.endsWith('.test.mjs')).map(name=>path.join(root,'verification',name));
const unit=execFileSync(process.execPath,['--test',...tests],{cwd:repo,encoding:'utf8',env:{...process.env,NODE_OPTIONS:'--test-reporter=tap'}});writeFileSync(path.join(root,'verification/module-tests.txt'),unit);
node('tools/verify-physics.mjs');
for(const game of ['hoops','soccer'])node('tools/run-browser.mjs',[],{env:{...process.env,GAMES:game,OUTPUT_SUFFIX:'-'+game}});
if(process.argv.includes('--repository-tests')){
  const out=execFileSync('npm',['test'],{cwd:repo,encoding:'utf8',maxBuffer:32*1024*1024,env:{...process.env,NODE_OPTIONS:'--test-reporter=tap'}});writeFileSync(path.join(root,'verification/repository-tests.txt'),out);
}
node('tools/pack-evidence.mjs');node('tools/build-report.mjs');node('tools/verify-package.mjs');
