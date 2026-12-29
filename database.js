const fs=require('node:fs');
const path=require('node:path');
const postgres=Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
let pool,local,initialized;
if(postgres) {
  const {Pool}=require('pg');
  pool=new Pool({connectionString:process.env.DATABASE_URL || process.env.POSTGRES_URL,max:3,idleTimeoutMillis:10000});
} else {
  if(process.env.VERCEL) throw Error('Production database connection is missing.');
  const folder=process.env.METRODOOM_DATA_DIR || path.join(__dirname,'data');
  fs.mkdirSync(folder,{recursive:true});
  local=new (require('node:sqlite').DatabaseSync)(path.join(folder,'metrodoom.sqlite'));
  local.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
}
const schema=`
CREATE TABLE IF NOT EXISTS users (
  id ${postgres?'SERIAL':'INTEGER'} PRIMARY KEY, username TEXT NOT NULL,
  salt TEXT NOT NULL,password_hash TEXT NOT NULL,created_at TEXT DEFAULT (CAST(CURRENT_TIMESTAMP AS TEXT))
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_folded ON users(lower(username));
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS sampler_audio (
  user_id INTEGER NOT NULL REFERENCES users(id),id TEXT NOT NULL,audio ${postgres?'BYTEA':'BLOB'} NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE TABLE IF NOT EXISTS user_data (
  user_id INTEGER NOT NULL REFERENCES users(id),name TEXT NOT NULL,value TEXT NOT NULL,
  revision INTEGER NOT NULL,updated_at TEXT DEFAULT (CAST(CURRENT_TIMESTAMP AS TEXT)),PRIMARY KEY(user_id,name)
);
CREATE TABLE IF NOT EXISTS login_limits (
  client TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires BIGINT NOT NULL
);`;
async function initialize() {
  if(!initialized) initialized=(async()=>{
    if(pool) {
      const client=await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(73912811)');
        await client.query(schema);
        await client.query('COMMIT');
      } catch(error) {await client.query('ROLLBACK');throw error;}
      finally {client.release();}
    } else local.exec(schema);
  })().catch(error=>{initialized=null;throw error;});
  return initialized;
}
async function execute(sql,args,read) {
  await initialize();
  if(pool) {
    let n=0;
    const result=await pool.query(sql.replace(/\?/g,()=>'$'+(++n)),args);
    return read?result.rows:{changes:result.rowCount};
  }
  const statement=local.prepare(sql);
  return read?statement.all(...args):statement.run(...args);
}
module.exports={
  all:(sql,...args)=>execute(sql,args,true),
  get:async(sql,...args)=>(await execute(sql,args,true))[0],
  run:(sql,...args)=>execute(sql,args,false),
  initialize
};
