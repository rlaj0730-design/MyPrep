import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url),helpers={exports:{}};
vm.createContext(helpers);vm.runInContext(ts.transpileModule(fs.readFileSync('src/lib/community.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,helpers);
const ctx={exports:{},require(id){if(id.endsWith('.css'))return {};if(id==='../lib/community')return helpers.exports;return require(id)}};vm.createContext(ctx);vm.runInContext(ts.transpileModule(fs.readFileSync('src/components/CommunityArticle.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,ctx);
const p={post_id:'test',title:'오늘 만든 도시락',content:'첫째 줄\n둘째 줄 <script>alert(1)</script>',author:'메이트',category:'후기',created_at:'2026-10-29T01:00:00Z',view_count:3};
const html=renderToStaticMarkup(React.createElement(ctx.exports.default,{post:p,posts:[p],comments:[{comment_id:'c',post_id:'test',author:'친구',content:'맛있겠어요'}],likes:[{post_id:'test',count:2,mine:1}],ready:true,busy:false,authorName:'나',onBack(){},onCategory(){},onOpen(){},onWrite(){},onLike:async()=>true,onComment:async()=>true}));
assert.match(html,/<article class="ca-article">/);assert.doesNotMatch(html,/<dialog/);assert.match(html,/오늘 만든 도시락/);assert.match(html,/맛있겠어요/);assert.match(html,/&lt;script&gt;/);assert.match(html,/aria-pressed="true"/);assert.match(html,/댓글 등록/);
console.log('PASS: article page layout, comment/like rendering, legacy category support and escaped user text');

const ownerHtml=renderToStaticMarkup(React.createElement(ctx.exports.default,{post:{...p,mine:1},posts:[p],comments:[],likes:[],ready:true,busy:false,authorName:'나',onBack(){},onCategory(){},onOpen(){},onWrite(){},onEdit(){},onDelete:async()=>true,onLike:async()=>true,onComment:async()=>true}));
assert.match(ownerHtml,/>수정<\/button>/);assert.match(ownerHtml,/>삭제<\/button>/);assert.doesNotMatch(html,/>수정<\/button>/);assert.doesNotMatch(html,/>삭제<\/button>/);
console.log('PASS: only author sees edit/delete controls');
