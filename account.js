const accountUI=id=>document.getElementById(id);
const records=new Map();
const revisions=new Map();
const pending=new Map();
let activeUser, writing, saveError;
async function api(path,method='GET',data) {
  const response=await fetch('/api/'+path,{method,headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined,cache:'no-store'});
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error),{status:response.status});
  return result;
}
function showSyncError(message) {
  accountUI('syncWarning').hidden=false;
  accountUI('syncText').textContent=message;
}
async function drainWrites() {
  try {
    while(pending.size) {
      const [key,value]=pending.entries().next().value;
      const result=await api('state','PUT',{key,value,revision:revisions.get(key)||0,userId:activeUser.userId});
      revisions.set(key,result.revision);
      if(pending.get(key)===value) pending.delete(key);
    }
    saveError=null;
    accountUI('syncWarning').hidden=true;
  } catch(err) {
    saveError=err;
    showSyncError('Unsaved changes. '+err.message);
    throw err;
  } finally { writing=null; }
}
const accountStore={
  saveMessage: 'Saved to your account.',
  getItem:key=>records.get(key)??null,
  setItem(key,value) {
    if(records.get(key)!==value) {records.set(key,value);pending.set(key,value);}
    return this.flush();
  },
  flush() {
    if(!pending.size) return Promise.resolve();
    if(!writing) writing=drainWrites();
    // Autosaves surface errors in the workspace. Explicit saves also await this promise.
    writing.catch(()=>{});
    return writing;
  }
};
window.addEventListener('beforeunload',event=>{
  if(pending.size){event.preventDefault();event.returnValue='';}
});
accountUI('retrySave').onclick=()=>accountStore.flush();
async function openWorkspace(user) {
  activeUser=user;
  for(const row of user.records) {records.set(row.name,row.value);revisions.set(row.name,row.revision);}
  // Import legacy saves once. Never replace a different record in an existing account.
  const retained=[];
  for(const suffix of ['instrument','pattern.v1','pattern.v2','drum-arrangements.v1','routines.v1']) {
    const key='metrodoom.'+suffix;
    let value;
    try {value=localStorage.getItem(key);} catch {break;}
    if(value===null) continue;
    if(records.has(key) && records.get(key)!==value) {
      if(suffix==='routines.v1' || suffix==='drum-arrangements.v1') {
        const server=JSON.parse(records.get(key)),legacy=JSON.parse(value);
        const merge=(items,name,item)=>{
          let target=name,index=1;
          while(Object.hasOwn(items,target) && JSON.stringify(items[target])!==JSON.stringify(item))
            target=name+' (import '+(index++)+')';
          items[target]=item;
        };
        if(Array.isArray(server)){
          const items=Object.create(null);
          for(const {name,...entry} of server)items[name]=entry;
          for(const {name,...entry} of legacy)merge(items,name,entry);
          value=JSON.stringify(Object.entries(items).map(([name,entry])=>({name,...entry})));
        } else {
          const items=Object.assign(Object.create(null),server);
          for(const [name,item] of Object.entries(legacy))merge(items,name,item);
          value=JSON.stringify(items);
        }
      } else {retained.push(suffix);continue;}
    }
    await accountStore.setItem(key,value);
    localStorage.removeItem(key);
  }
  accountUI('accountName').textContent=user.username;
  for(const url of ['/app.js','/sampler.js']) {
    const script=document.createElement('script');
    script.src=url;
    await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(new Error('Unable to load workspace.'));document.body.append(script);});
  }
  if(retained.length) showSyncError('Existing account settings kept. Conflicting legacy settings remain in browser storage.');
}
accountUI('logout').onclick=async()=>{
  try {
    await accountStore.flush();
    await api('logout','POST',{userId:activeUser.userId});
    location.replace('/signin');
  } catch(err){showSyncError(err.message);}
};
(async()=>{
  try { await openWorkspace(await api('state')); }
  catch(err) {
    if(err.status===401) location.replace('/signin');
    else showSyncError(err.message);
  }
})();
