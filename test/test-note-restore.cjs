const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStore}=require('../electron/sticky-store');
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'notes-restore-'));try{
const store=createStore(dir);const id=store.newId();const raw='---\ntitle: "云端便签"\ntags: ["随想"]\nupdated: 2026-12-08T00:00:00.000Z\n---\n\n云端正文';let uploads=0;
const target={key:'test',download:async()=>[{id,raw}],upload:async()=>{uploads++}};
store.connect(target);await store.drain();assert.equal(store.get(id).body,'云端正文');assert.equal(uploads,0);
store.save(id,{title:'本地编辑',tags:[],body:'保留本地'});store.connect({...target});await store.drain();assert.equal(store.get(id).body,'保留本地');
store.remove(id);store.connect({...target});await store.drain();assert.equal(store.get(id),null);store.disconnect();console.log('NOTE_RESTORE_OK');
}finally{fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
