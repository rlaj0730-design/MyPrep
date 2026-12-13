import assert from 'node:assert/strict';
import {recipes} from '../src/lib/recipes.ts';
import {photoRecommendations,ingredientKey} from '../src/lib/photo-recommendation.ts';
const result=photoRecommendations(recipes,['닭가슴살','당근','양파']);
assert.equal(result[0].recipe.id,13);
const curry=result.find(r=>r.recipe.id===1);
assert.deepEqual(result[0].matches,['닭가슴살','당근','양파']);
assert.ok(curry.missing.includes('카레가루'));
assert.ok(curry.missing.includes('쌀'));
assert.ok(result.every(r=>r.matches.length>0&&r.recipe.suitable&&r.recipe.review==='검토완료'));
for(const row of result){assert.equal(row.matches.length+row.missing.length,row.recipe.ingredients.length);assert.ok(row.matches.every(n=>!row.missing.includes(n)))}
assert.deepEqual(photoRecommendations(recipes,[]),[]);
assert.deepEqual(photoRecommendations(recipes,['아보카도']),[]);
assert.deepEqual(photoRecommendations([],['양파']),[]);
assert.equal(ingredientKey(' 양송이 버섯 '),'버섯');
assert.deepEqual(photoRecommendations(recipes,['닭고기','닭가슴살']),photoRecommendations(recipes,['닭가슴살']));
const selected=recipes.filter(r=>r.id!==1);assert.ok(!photoRecommendations(selected,['당근']).some(r=>r.recipe.id===1));
console.log('PASS: ingredient matches, missing ingredients, deduped aliases, no invented matches, eligibility and excluded menus');
