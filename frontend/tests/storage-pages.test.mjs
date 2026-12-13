import assert from 'node:assert/strict';
import {storagePage} from '../src/lib/storage-pages.ts';
const rows=Array.from({length:17},(_,id)=>({id}));
const first=storagePage(rows,1),second=storagePage(rows,2),last=storagePage(rows,3);
assert.equal(first.rows.length,6);assert.equal(first.pages,3);assert.equal(second.rows[0].id,6);assert.equal(last.rows.length,5);
assert.deepEqual([...first.rows,...second.rows,...last.rows],rows);
assert.equal(storagePage(rows.slice(0,5),3).page,1,'last page clamps after consumed items disappear');
assert.equal(storagePage([],9).page,1);assert.equal(storagePage([],9).pages,1);assert.deepEqual(storagePage([],1).rows,[]);
console.log('PASS: six-item pages preserve all rows, page clamp after removal and empty fridge');
