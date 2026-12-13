import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {recipes} from '../src/lib/recipes.ts';
const ctx={exports:{}};vm.createContext(ctx);vm.runInContext(ts.transpileModule(fs.readFileSync('src/lib/taste-recommendation.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);
const {recommendByTaste,tasteQuestions}=ctx.exports;
assert.equal(recommendByTaste(recipes,{flavor:'spicy',texture:'fluffy',time:'quick'})[0].recipe.id,12,'spicy rice and quick preparation should select kimchi rice');
assert.equal(recommendByTaste(recipes,{flavor:'creamy',texture:'soft',time:'normal'})[0].recipe.id,24,'creamy, soft and 30-minute range should select mushroom risotto');
for(const flavor of tasteQuestions[0].options)for(const texture of tasteQuestions[1].options)for(const time of tasteQuestions[2].options){const results=recommendByTaste(recipes,{flavor:flavor.id,texture:texture.id,time:time.id});assert.ok(results.length>0&&results.length<=8);assert.ok(results.every(r=>r.recipe.suitable&&r.recipe.review==='검토완료'));assert.ok(results.every(r=>r.reasons.length&&r.reasons.every(Boolean)));assert.ok(results.every((r,i)=>i===0||results[i-1].score>=r.score));if(time.id==='quick')assert.ok(results.every(r=>r.recipe.time<=20));if(time.id==='normal')assert.ok(results.every(r=>r.recipe.time<=35))}
assert.equal(recommendByTaste([],{flavor:'any',texture:'any',time:'any'}).length,0);
const hidden=recipes.filter(r=>r.id!==12);assert.ok(recommendByTaste(hidden,{flavor:'spicy',texture:'fluffy',time:'quick'}).every(r=>r.recipe.id!==12));
console.log('PASS: taste/texture examples, all 60 answer combinations, hard cooking time limits, hidden items, valid reasons and empty pool');
