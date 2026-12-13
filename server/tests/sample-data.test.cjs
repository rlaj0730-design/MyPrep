'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { buildPreparation, SOURCE } = require('../lib/recipe-preparation');
const root = path.resolve(__dirname, '../..');
const data = JSON.parse(fs.readFileSync(path.join(root,'database/sample/recipes.json'),'utf8'));

test('sample recipes retain original demo fields and distinct sample IDs', async () => {
  const original = await import(pathToFileURL(path.join(root,'frontend/src/lib/recipes.ts')).href);
  assert.equal(data.data_kind, 'SAMPLE_ONLY');
  assert.equal(data.recipes.length, 10);
  const ids = new Set();
  for (const row of data.recipes) {
    const { sample_id, source_demo_recipe_id, ...recipe } = row;
    assert(!ids.has(sample_id)); ids.add(sample_id);
    assert(sample_id >= 900001);
    assert.deepEqual(recipe, original.recipes.find(r => r.id === source_demo_recipe_id));
    assert(row.ingredients.every(i => i.amount > 0 && i.basis > 0));
  }
});

test('sample costs scale servings and preserve unknown cost as null', () => {
  const row = data.recipes[0];
  const lines = row.ingredients.map((i, index) => ({
    line_no:index+1, ingredient_id:String(900000+i.id), ingredient_name:i.name,
    raw_name:i.name, raw_text:i.name, quantity:String(i.amount), unit:i.unit,
    base_quantity:['g','kg','mL','ml','L'].includes(i.unit)?String(i.amount):null,
    base_unit:['g','kg','mL','ml','L'].includes(i.unit)?i.unit:null, flags:'[]',
  }));
  const prices = row.ingredients.map(i => ({ ingredient_id:String(900000+i.id), price_krw:String(i.price), unit_quantity:String(i.basis), unit_name:i.unit }));
  const purchases = row.ingredients.map(i => ({ ingredient_id:String(900000+i.id), purchase_unit_id:String(i.id), unit_name:i.packName, unit_quantity:String(i.pack), quantity_unit:i.unit, is_default:1, source_note:SOURCE }));
  const input={header:{recipe_id:String(row.sample_id),servings_from_text:1,servings_status:'sample_fixture'},lines,prices,purchases,priceDate:'2026-01-01',meals:3,baseMeals:null,owned:[]};
  const three=buildPreparation(input),six=buildPreparation({...input,meals:6});
  assert.equal(three.data_kind,'SYNTHETIC');
  assert.equal(three.baseline_source,'sample_fixture');
  assert.equal(Number(six.known_total_krw),Number(three.known_total_krw)*2);
  const owned=buildPreparation({...input,owned:lines.map(r=>String(r.line_no))});
  assert.equal(owned.remaining_cost_krw,'0.00');
  const partial=buildPreparation({...input,lines:[...lines,{line_no:99,ingredient_id:null,raw_name:'샘플 미확인 양념',raw_text:'약간',quantity:null,unit:null,base_quantity:null,base_unit:null,flags:'[]'}]});
  assert.equal(partial.is_partial,true);
  assert.equal(partial.unpriced_remaining_lines,1);
  assert.equal(partial.rows.at(-1).usage_cost_krw,null);
  assert.equal(partial.known_total_krw,three.known_total_krw);
});

test('sample SQL regeneration is deterministic and never selects production DB', () => {
  const seed=path.join(root,'database/sample/seed.sql');
  const before=fs.readFileSync(seed,'utf8');
  execFileSync('python',['scripts/sample/generate_seed.py'],{cwd:root});
  assert.equal(fs.readFileSync(seed,'utf8'),before);
  assert.match(before,/USE safety_db_sample;/);
  assert.doesNotMatch(before,/USE\s+safety_db\s*;/i);
  assert.doesNotMatch(before,/\b(?:DROP|TRUNCATE|UPDATE|DELETE)\s/i);
  assert.match(before,/SYNTHETIC/);
  assert.match(before,/sample_fixture/);
  assert.match(before,/sample_unresolved/);
  const schema=fs.readFileSync(path.join(root,'database/sample/schema.sql'),'utf8');
  assert.doesNotMatch(schema.split('\n').filter(line => !line.trim().startsWith('--')).join('\n'),/\bsafety_db\./);
  assert.match(schema,/REFERENCES recipe_raw/);
});
