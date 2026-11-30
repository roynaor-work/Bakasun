import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from './build.mjs';
import {renderSample} from './preview.mjs';

const {questions}=build();
const outputs=[['../data/hebrew.json',JSON.stringify(questions,null,2)+'\n'],['../sample.html',renderSample(questions)]];
for(const [relative,content] of outputs){
 const filename=fileURLToPath(new URL(relative,import.meta.url));
 if(process.argv.includes('--check')){
  if(!fs.existsSync(filename)||fs.readFileSync(filename,'utf8')!==content)throw Error(`Not reproducible: ${relative}`);
 }else fs.writeFileSync(filename,content);
}
console.log(`${process.argv.includes('--check')?'Reproduced':'Generated'} ${questions.length} questions and 70 preview cards.`);
