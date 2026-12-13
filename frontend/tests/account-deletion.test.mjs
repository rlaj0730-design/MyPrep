import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {spawnSync} from 'node:child_process';
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const moduleUrl=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const plan=await import(moduleUrl(compile(readFileSync('src/lib/account-deletion.ts','utf8'))));
const routeSource=compile(readFileSync('app/api/account/route.ts','utf8')).replace(/import .*?from ['"]cloudflare:workers['"];?/, 'const env=globalThis.__testAccountEnv;').replace(/import .*?from ['"].*account-deletion['"];?/,`const accountDeletionStatements=${JSON.stringify(plan.accountDeletionStatements)};`);
let batchCalls=0,removed=[];
const fakeDB={prepare(sql){return {bind(...args){return {sql,args,async all(){return {results:args[1]===''?[{attachment_id:'owned-photo'}]:[]}}}}}},async batch(statements){batchCalls++;assert(statements.every(s=>s.args.every(id=>id==='owner')));}};
globalThis.__testAccountEnv={DB:fakeDB,BUCKET:{async delete(keys){removed.push(...keys)}}};
const {DELETE}=await import(moduleUrl(routeSource));
const request=(headers={},body={confirmation:'회원 탈퇴'})=>new Request('https://test.invalid/api/account',{method:'DELETE',headers:{origin:'https://test.invalid','content-type':'application/json','oai-authenticated-user-id':'owner',...headers},body:JSON.stringify(body)});
assert.equal((await DELETE(request({'oai-authenticated-user-id':''}))).status,401);
assert.equal((await DELETE(request({origin:'https://other.invalid'}))).status,403);
assert.equal((await DELETE(request({}, {confirmation:'wrong'}))).status,400);
assert.equal(batchCalls,0);
assert.equal((await DELETE(request({}, {confirmation:'회원 탈퇴',member_id:'someone-else'}))).status,200);
assert.equal(batchCalls,1);assert.deepEqual(removed,['photos/owned-photo']);
globalThis.__testAccountEnv.BUCKET.delete=async()=>{throw Error('storage unavailable')};
assert.equal((await DELETE(request())).status,500);assert.equal(batchCalls,1);
const sqlite=spawnSync('python3',['-c',String.raw`
import json,sqlite3,sys
statements=json.loads(sys.stdin.read());db=sqlite3.connect(':memory:')
for name in ['member','favorite','hidden_recipe','cooked_recipe','mealprep_inventory','pantry_item','community_attachment']:
 db.execute('CREATE TABLE '+name+'(member_id TEXT)');db.executemany('INSERT INTO '+name+' VALUES(?)',[('owner',),('other',)])
db.execute('CREATE TABLE community(post_id TEXT,member_id TEXT)');db.executemany('INSERT INTO community VALUES(?,?)',[('mine','owner'),('theirs','other')])
for name in ['community_comment','community_like','community_view']:
 db.execute('CREATE TABLE '+name+'(member_id TEXT,post_id TEXT)');db.executemany('INSERT INTO '+name+' VALUES(?,?)',[('owner','theirs'),('other','mine'),('other','theirs')])
db.commit()
with db:
 for sql in statements:db.execute(sql,['owner']*sql.count('?'))
for name in ['member','favorite','hidden_recipe','cooked_recipe','mealprep_inventory','pantry_item','community_attachment','community']:
 assert db.execute('SELECT COUNT(*) FROM '+name+' WHERE member_id=?',('owner',)).fetchone()[0]==0
 assert db.execute('SELECT COUNT(*) FROM '+name+' WHERE member_id=?',('other',)).fetchone()[0]==1
for name in ['community_comment','community_like','community_view']:
 assert db.execute('SELECT * FROM '+name).fetchall()==[('other','theirs')]
print('Deletion SQL isolates the departing member and preserves unrelated records.')
`],{input:JSON.stringify(plan.accountDeletionStatements),encoding:'utf8'});
assert.equal(sqlite.status,0,sqlite.stderr);console.log(sqlite.stdout.trim());
console.log('PASS: authentication, origin, explicit confirmation, ownership, photo failure, deletion SQL. No production data accessed.');
delete globalThis.__testAccountEnv;
