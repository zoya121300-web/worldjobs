require('dotenv').config({path:['.env.development.local','.env']});
const express=require('express'), cors=require('cors'), helmet=require('helmet'), rateLimit=require('express-rate-limit');
const bcrypt=require('bcryptjs'), jwt=require('jsonwebtoken'), Database=require('better-sqlite3'), fs=require('fs'), crypto=require('crypto');
if(!process.env.JWT_SECRET || process.env.JWT_SECRET.length<32){
  if(process.env.NODE_ENV==='production') throw new Error('JWT_SECRET (32+ characters) must be set in production.');
  // Dev-only fallback so signup works locally; sessions reset whenever the API restarts.
  process.env.JWT_SECRET=crypto.randomBytes(48).toString('hex');
  console.warn('JWT_SECRET not set: using a temporary development secret.');
}
fs.mkdirSync('data',{recursive:true}); const db=new Database('data/worldjobs.sqlite');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'seeker');
CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY,owner INTEGER,title TEXT,company TEXT,country TEXT,city TEXT,workplace TEXT,type TEXT,salary TEXT,description TEXT,requirements TEXT,status TEXT DEFAULT 'open',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS applications(id INTEGER PRIMARY KEY,job_id INTEGER,seeker_id INTEGER,note TEXT,status TEXT DEFAULT 'Submitted',created TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(job_id,seeker_id));
CREATE TABLE IF NOT EXISTS saved_jobs(user_id INTEGER,job_id INTEGER,PRIMARY KEY(user_id,job_id));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,name TEXT,email TEXT,subject TEXT,message TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
`);
const app=express(); app.use(helmet()); app.use(cors({origin:process.env.CLIENT_ORIGIN||'http://localhost:5173'})); app.use(express.json({limit:'100kb'}));
app.use('/api',rateLimit({windowMs:900000,limit:250}));
const clean=(x,n=5000)=>String(x||'').trim().slice(0,n);
const sign=u=>jwt.sign({id:u.id,role:u.role},process.env.JWT_SECRET,{expiresIn:'8h'});
function auth(req,res,next){try{req.user=jwt.verify((req.headers.authorization||'').replace(/^Bearer /,''),process.env.JWT_SECRET);next()}catch{return res.status(401).json({error:'Please sign in.'})}}
const role=(...rs)=>(req,res,next)=>rs.includes(req.user.role)?next():res.status(403).json({error:'Not authorized.'});
app.post('/api/register',async(req,res)=>{const name=clean(req.body.name,100),email=clean(req.body.email,254).toLowerCase(),password=String(req.body.password||''),r=['seeker','employer'].includes(req.body.role)?req.body.role:'seeker';if(!name||!email||password.length<8)return res.status(400).json({error:'Name, email and a password of at least 8 characters are required.'});try{const hash=await bcrypt.hash(password,12),x=db.prepare('INSERT INTO users(name,email,hash,role) VALUES(?,?,?,?)').run(name,email,hash,r),u={id:x.lastInsertRowid,name,email,role:r};res.status(201).json({token:sign(u),user:u})}catch(e){if(e.code==='SQLITE_CONSTRAINT_UNIQUE')return res.status(409).json({error:'This email is already registered.'});console.error('Register failed:',e);return res.status(500).json({error:'Could not create account. Please try again.'})}});
app.post('/api/login',async(req,res)=>{const email=clean(req.body.email,254).toLowerCase(),u=db.prepare('SELECT * FROM users WHERE email=?').get(email);if(!u||!(await bcrypt.compare(String(req.body.password||''),u.hash)))return res.status(401).json({error:'Email or password is incorrect.'});const user={id:u.id,name:u.name,email:u.email,role:u.role};res.json({token:sign(user),user})});
app.get('/api/jobs',(req,res)=>{let sql="SELECT * FROM jobs WHERE status='open'",a=[];for(const [k,col] of [['q','title'],['country','country']])if(clean(req.query[k],100)){sql+=` AND ${col} LIKE ?`;a.push('%'+clean(req.query[k],100)+'%')}if(req.query.remote==='1')sql+=" AND workplace='Remote'";res.json(db.prepare(sql+' ORDER BY created DESC LIMIT 100').all(...a))});
app.get('/api/jobs/:id',(req,res)=>{const j=db.prepare("SELECT * FROM jobs WHERE id=? AND status='open'").get(req.params.id);j?res.json(j):res.status(404).json({error:'Job not found.'})});
app.post('/api/jobs',auth,role('employer','admin'),(req,res)=>{const b=req.body;if(!clean(b.title,160)||!clean(b.company,160)||!clean(b.country,100)||!clean(b.description,10000))return res.status(400).json({error:'Title, company, country and description are required.'});const x=db.prepare('INSERT INTO jobs(owner,title,company,country,city,workplace,type,salary,description,requirements) VALUES(?,?,?,?,?,?,?,?,?,?)').run(req.user.id,clean(b.title,160),clean(b.company,160),clean(b.country,100),clean(b.city,100),['Remote','Hybrid','On-site'].includes(b.workplace)?b.workplace:'On-site',clean(b.type,40)||'Full-time',clean(b.salary,100),clean(b.description,10000),clean(b.requirements,5000));res.status(201).json({id:x.lastInsertRowid})});
app.post('/api/jobs/:id/apply',auth,role('seeker'),(req,res)=>{if(!db.prepare("SELECT id FROM jobs WHERE id=? AND status='open'").get(req.params.id))return res.status(404).json({error:'Job unavailable.'});try{const x=db.prepare('INSERT INTO applications(job_id,seeker_id,note) VALUES(?,?,?)').run(req.params.id,req.user.id,clean(req.body.note,3000));res.status(201).json({id:x.lastInsertRowid,status:'Submitted'})}catch{return res.status(409).json({error:'You have already applied.'})}});
app.get('/api/my-applications',auth,role('seeker'),(req,res)=>res.json(db.prepare('SELECT a.*,j.title,j.company FROM applications a JOIN jobs j ON j.id=a.job_id WHERE seeker_id=? ORDER BY a.created DESC').all(req.user.id)));
app.post('/api/contact',(req,res)=>{const b=req.body;if(!clean(b.name,100)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(b.email,254))||!clean(b.subject,160)||clean(b.message,5000).length<10)return res.status(400).json({error:'Please complete all contact fields correctly.'});db.prepare('INSERT INTO messages(name,email,subject,message) VALUES(?,?,?,?)').run(clean(b.name,100),clean(b.email,254),clean(b.subject,160),clean(b.message,5000));res.status(201).json({message:'Message saved locally. Email delivery is not configured.'})});
app.listen(process.env.PORT||4000,()=>console.log('worldJobs API started'));
