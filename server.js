const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const derive = promisify(crypto.scrypt);
const folder = process.env.METRODOOM_DATA_DIR || path.join(__dirname,'data');
fs.mkdirSync(folder,{recursive:true});
const db = new DatabaseSync(path.join(folder,'metrodoom.sqlite'));
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
  CREATE TABLE IF NOT EXISTS sampler_audio (
    user_id INTEGER NOT NULL REFERENCES users(id), id TEXT NOT NULL, audio BLOB NOT NULL,
    PRIMARY KEY(user_id,id)
  );
  CREATE TABLE IF NOT EXISTS user_data (
    user_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL,
    value TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id,name)
  );
`);
const assets = new Map(Object.entries({'/':'index.html','/signin':'signin.html','/signup':'signin.html','/signin.css':'signin.css','/signin.js':'signin.js','/style.css':'style.css','/app.js':'app.js','/sampler.js':'sampler.js','/account.js':'account.js'}));
for (const name of fs.readdirSync(path.join(__dirname,'samples'))) {
  if (/^[a-z-]+\.wav$/.test(name)) assets.set('/samples/'+name,path.join('samples',name));
}
const types = {'.wav':'audio/wav','.html':'text/html','.css':'text/css','.js':'text/javascript'};
const keys = new Set(['pattern.v1','pattern.v2','drum-arrangements.v1','routines.v1','instrument','settings.v1','sampler-kits.v1'].map(k=>'metrodoom.'+k));
const ttl = 30*86400;
const attempts = new Map();
function fail(status,message) { throw Object.assign(new Error(message),{status}); }
function sessionHash(req) {
  const token = /(?:^|;\s*)metro_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || '';
  return crypto.createHash('sha256').update(token).digest('hex');
}
function cookie(res,token,age,secure) {
  res.setHeader('Set-Cookie','metro_session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(secure?'; Secure':''));
}
function reply(res,data) {
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function body(req) {
  if (req.headers['content-type']?.split(';')[0]!=='application/json') fail(415,'JSON required.');
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>8*1024*1024) fail(413,'Save is too large.');
    chunks.push(chunk);
  }
  let value;
  try {value=JSON.parse(Buffer.concat(chunks));} catch {fail(400,'Invalid JSON.');}
  if(!value || typeof value!=='object' || Array.isArray(value)) fail(400,'Invalid request.');
  return value;
}
function validateValue(key,value) {
  if(!keys.has(key) || typeof value!=='string') fail(400,'Invalid save.');
  if(key.endsWith('.instrument')) {
    if(!['drums','metronome','tuner','sampler'].includes(value)) fail(400,'Invalid instrument.');
  } else {
    let parsed;
    try {parsed=JSON.parse(value);} catch {fail(400,'Invalid save data.');}
    if(!parsed || typeof parsed!=='object') fail(400,'Invalid save data.');
  }
}
function snapshot(user) {
  const records=db.prepare('SELECT name,value,revision FROM user_data WHERE user_id=?').all(user.id);
  return {username:user.username,userId:user.id,records};
}
async function handle(req,res) {
  const route=req.url.split('?')[0];
  const asset=assets.get(route);
  if(req.method==='GET' && ['/','/signin','/signup'].includes(route)) {
    const signedIn=db.prepare('SELECT 1 FROM sessions WHERE token_hash=? AND expires>?').get(sessionHash(req),Date.now());
    res.setHeader('Cache-Control','no-store');
    if ((!signedIn && route==='/') || (signedIn && route!=='/')) {
      res.writeHead(303,{Location:signedIn ? '/' : '/signin'});res.end();return;
    }
  }
  if(asset && req.method==='GET') {
    res.setHeader('Content-Type',types[path.extname(asset)]+'; charset=utf-8');
    fs.createReadStream(path.join(__dirname,asset)).pipe(res); return;
  }
  if(!route.startsWith('/api/')) fail(404,'Not found.');
  if(req.method!=='GET' && req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) fail(403,'Origin mismatch.');
  const secure=Boolean(req.socket.encrypted) || process.env.METRODOOM_SECURE_COOKIE==='1';
  if(req.method==='POST' && ['/api/register','/api/login'].includes(route)) {
    const {username,password}=await body(req);
    if(typeof username!=='string' || !/^[a-zA-Z0-9_.-]{3,40}$/.test(username) ||
       typeof password!=='string' || password.length<8 || password.length>256) fail(400,'Use a 3–40 character username and an 8–256 character password.');
    const ip=req.socket.remoteAddress, now=Date.now();
    for(const [key,item] of attempts) if(item.until<=now) attempts.delete(key);
    const limit=attempts.get(ip) || {count:0,until:now+600000};
    if(++limit.count>40) fail(429,'Too many attempts. Try again in ten minutes.');
    attempts.set(ip,limit);
    let user=db.prepare('SELECT * FROM users WHERE username=?').get(username);
    if(route==='/api/register') {
      if(user) fail(409,'Username is already in use.');
      const salt=crypto.randomBytes(16).toString('hex');
      const hash=(await derive(password,salt,64)).toString('hex');
      const result=db.prepare('INSERT OR IGNORE INTO users(username,salt,password_hash) VALUES(?,?,?)').run(username,salt,hash);
      if(!result.changes) fail(409,'Username is already in use.');
      user={id:result.lastInsertRowid,username};
    } else {
      const hash=await derive(password,user?.salt || 'absent-user',64);
      if(!user || !crypto.timingSafeEqual(hash,Buffer.from(user.password_hash,'hex'))) fail(401,'Incorrect username or password.');
    }
    db.prepare('DELETE FROM sessions WHERE expires<=? OR token_hash=?').run(now,sessionHash(req));
    const token=crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),user.id,now+ttl*1000);
    cookie(res,token,ttl,secure); reply(res,snapshot(user)); return;
  }
  const user=db.prepare('SELECT u.id,u.username FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>?').get(sessionHash(req),Date.now());
  if(!user) fail(401,'Sign in to open your workspace.');
  if(route==='/api/state' && req.method==='GET') {reply(res,snapshot(user));return;}
  if(route==='/api/sampler/audio' && req.method==='POST') {
    if(req.headers['x-user-id']!==String(user.id)) fail(409,'Account changed. Reload the page.');
    if(req.headers['content-type']!=='application/octet-stream') fail(415,'Expected audio bytes.');
    const chunks=[]; let size=0;
    for await(const chunk of req) {
      size+=chunk.length;
      if(size>24*1024*1024) fail(413,'Sample exceeds 24 MB.');
      chunks.push(chunk);
    }
    if(!size) fail(400,'Empty sample.');
    const bytes=Buffer.concat(chunks),id=crypto.createHash('sha256').update(bytes).digest('hex');
    db.prepare('INSERT OR IGNORE INTO sampler_audio VALUES(?,?,?)').run(user.id,id,bytes);
    reply(res,{id});return;
  }
  if(req.method==='GET' && /^\/api\/sampler\/audio\/[a-f0-9]{64}$/.test(route)) {
    const row=db.prepare('SELECT audio FROM sampler_audio WHERE user_id=? AND id=?').get(user.id,route.split('/').pop());
    if(!row) fail(404,'Sample unavailable.');
    res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
    res.end(row.audio);return;
  }
  const data=await body(req);
  if(data.userId!==user.id) fail(409,'Account changed in another tab. Reload this page.');
  if(route==='/api/logout' && req.method==='POST') {
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sessionHash(req));cookie(res,'',0,secure);reply(res,{});return;
  }
  if(route==='/api/state' && req.method==='PUT') {
    const {key,value,revision}=data;
    validateValue(key,value);
    if(!Number.isSafeInteger(revision) || revision<0) fail(400,'Invalid revision.');
    const result=revision===0
      ? db.prepare('INSERT OR IGNORE INTO user_data(user_id,name,value,revision) VALUES(?,?,?,1)').run(user.id,key,value)
      : db.prepare('UPDATE user_data SET value=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND name=? AND revision=?').run(value,user.id,key,revision);
    if(!result.changes) fail(409,'This save changed in another tab. Reload before editing it.');
    reply(res,{revision:revision+1});return;
  }
  fail(404,'Not found.');
}
http.createServer((req,res)=>handle(req,res).catch(err=>{
  if(!err.status) console.error(err.message);
  res.writeHead(err.status || 500,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify({error:err.status?err.message:'Database request failed.'}));
})).listen(process.env.PORT || 3000);
