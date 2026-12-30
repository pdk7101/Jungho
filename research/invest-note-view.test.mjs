import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareNote} from './invest-note.mjs';
import {buildNoteList} from './invest-note-view.mjs';
const record=(id,category='memo',body='private body',createdAt='2026-12-30T00:00:00.000Z')=>({revision:1,note:prepareNote({id,category,title:'Note '+id,body,createdAt}).note});
const list=(records,opts={})=>buildNoteList({records,syntheticOnly:true,...opts});
test('private body omitted',()=>{const r=list([record('a')]);assert.equal(r.status,'NOTE_LIST_READY');assert.equal(r.items[0].categoryLabel,'자유 메모');assert.equal(Object.hasOwn(r.items[0],'body'),false)});
test('search title and body case insensitive',()=>{const a=record('a','memo','SCHD');assert.equal(list([a],{query:'schd'}).total,1);assert.equal(list([a],{query:'Note A'}).total,1);assert.equal(list([a],{query:'absent'}).total,0)});
test('category filter',()=>assert.equal(list([record('a'),record('b','study')],{category:'study'}).items[0].id,'b'));
test('latest first',()=>assert.equal(list([record('a','memo','x','2026-12-29T00:00:00.000Z'),record('b')]).items[0].id,'b'));
test('pagination',()=>{const a=Array.from({length:21},(_,i)=>record(String(i).padStart(2,'0')));assert.equal(list(a).items.length,20);assert.equal(list(a,{page:2}).items[0].id,'20')});
test('duplicate rejected',()=>assert.equal(list([record('a'),record('a')]).reason,'RECORD'));
test('invalid revision rejected',()=>assert.equal(list([{...record('a'),revision:0}]).reason,'RECORD'));
test('noncanonical note rejected',()=>{const a=record('a');a.note.visibility='public';assert.equal(list([a]).reason,'RECORD')});
test('authorization and invalid filters',()=>{assert.equal(list([],{syntheticOnly:false}).reason,'INPUT');assert.equal(list([],{category:'unknown'}).reason,'INPUT');assert.equal(list([],{page:0}).reason,'INPUT')});

test('new categories filter and label without changing legacy records',()=>{const rows=[record('a','dividend'),record('b','psychology'),record('c','study')];assert.equal(list(rows,{category:'dividend'}).items[0].categoryLabel,'배당·현금흐름');assert.equal(list(rows,{category:'psychology'}).items[0].categoryLabel,'투자 심리');assert.equal(list(rows,{category:'study'}).items[0].categoryLabel,'투자 공부');assert.equal(rows[2].note.category,'study')});
