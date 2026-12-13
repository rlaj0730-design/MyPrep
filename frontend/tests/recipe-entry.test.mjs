import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as recipeData from '../src/lib/recipes.ts';
import * as extras from '../src/lib/recipe-extras.ts';
import * as detailed from '../src/lib/detailed-recipes.ts';
const require=createRequire(import.meta.url);
const code=ts.transpileModule(fs.readFileSync('src/components/RecipeNotebook.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const ctx={exports:{},require(id){if(id.endsWith('.css'))return {};if(id==='../lib/recipes')return recipeData;if(id==='../lib/recipe-extras')return extras;if(id==='../lib/detailed-recipes')return detailed;return require(id)}};vm.createContext(ctx);vm.runInContext(code,ctx);
const RecipeNotebook=ctx.exports.default;
const props={recipe:recipeData.recipes[1],meals:3,onMeals(){},checked:[],onChecked(){},ready:true,busy:false,saved:false,onFavorite(){},onCooked(){},cooked:false,onBack(){}};
const cost=renderToStaticMarkup(React.createElement(RecipeNotebook,{...props,initialTab:'ingredients'}));
const cooking=renderToStaticMarkup(React.createElement(RecipeNotebook,{...props,initialTab:'cooking'}));
const isHidden=(html,id)=>new RegExp('<section[^>]*id="'+id+'"[^>]*hidden=""').test(html);
assert.equal(isHidden(cost,'mp-panel-ingredients'),false);
assert.equal(isHidden(cost,'mp-panel-cooking'),true);
assert.equal(isHidden(cooking,'mp-panel-ingredients'),true);
assert.equal(isHidden(cooking,'mp-panel-cooking'),false);
assert.match(cost,/6,540원/);
const checked=renderToStaticMarkup(React.createElement(RecipeNotebook,{...props,checked:[11]}));
assert.match(checked,/data-testid="remaining-cost">2,340원/,'owned ingredients still deduct from the calculator');
console.log('PASS: cost and cooking entry buttons select the correct visible panel; existing ownership deduction remains intact');

for(const r of recipeData.recipes.filter(r=>r.suitable)){const steps=detailed.detailedSteps(r,3);assert.equal(steps.length,5,'every public recipe includes four detailed cooking stages plus portioning');assert.ok(steps.every(s=>s.paragraphs.length>=2));assert.ok(steps.every(s=>!s.paragraphs.join('').includes('{water}')))}
assert.match(detailed.detailedSteps(recipeData.recipes[3],3)[2].paragraphs[0],/1200ml/);
assert.match(cooking,/밥과 볶음 재료 준비하기/);
assert.match(cooking,/5단계로 이동/);
console.log('PASS: all 24 public recipes have detailed stages, scaled water instructions and five-page navigation');

const defaultView=renderToStaticMarkup(React.createElement(RecipeNotebook,props));
assert.equal(isHidden(defaultView,'mp-panel-cooking'),false,'recipe opens cooking first by default');
assert.ok(defaultView.indexOf('id="mp-tab-cooking"')<defaultView.indexOf('id="mp-tab-ingredients"'),'cooking tab comes first');
assert.doesNotMatch(cost,/만들어봤어요/,'ingredient view has no cooking history button');
assert.doesNotMatch(cooking,/만들어봤어요/,'removed cooking history action stays out of the recipe');
console.log('PASS: recipe-first default/tab order and cooking-only cooking history');
