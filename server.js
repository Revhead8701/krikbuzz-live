require('dotenv').config();
const express=require('express'),http=require('http'),mongoose=require('mongoose'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),helmet=require('helmet'),rateLimit=require('express-rate-limit'),{WebSocketServer}=require('ws');
const G=require('./game');
const {JWT_SECRET,MONGO_URI='mongodb://127.0.0.1:27017/krikbuzz',PORT=3000}=process.env;
if(!JWT_SECRET)throw new Error('Set JWT_SECRET in .env');
const {Schema,model}=mongoose, str={type:String,required:true};
const User=model('User',new Schema({name:str,email:{...str,unique:true,lowercase:true},passwordHash:str,role:{type:String,default:'fan'}},{timestamps:true}));
const ballSchema=new Schema({matchId:str,seq:Number,game:Number,innings:Number,over:Number,ball:Number,type:{type:String},runs:Number,extras:Number,wicket:Boolean,batter:Number,batterRuns:Number,target:Number,totalRuns:Number,totalWickets:Number,legalBalls:Number,striker:Number,other:Number,commentary:String},{timestamps:true});
ballSchema.index({matchId:1,seq:1},{unique:true});const Ball=model('Ball',ballSchema);
const predSchema=new Schema({userId:{type:Schema.Types.ObjectId,ref:'User'},matchId:str,game:Number,innings:Number,over:Number,bucket:str,points:{type:Number,default:0},status:{type:String,default:'pending'}});
predSchema.index({userId:1,matchId:1,game:1,innings:1,over:1},{unique:true});const Pred=model('Prediction',predSchema);
const Chat=model('Chat',new Schema({userId:Schema.Types.ObjectId,name:String,matchId:str,text:str},{timestamps:true}));

let S=G.fresh(), lockedOver=0;
const clients=new Set();
const send=(ws,m)=>ws.readyState===1&&ws.send(JSON.stringify(m));
const broadcast=m=>{for(const c of clients)c.queue?c.queue.push(m):send(c,m)};
const msg=b=>({...b,type:'ball',kind:b.type,matchId:'demo'});

async function tick(){
 const {ball,state}=G.nextBall(S);
 lockedOver=ball.over; // lock before any await
 await Ball.create({...ball,matchId:'demo'});
 S=state;broadcast(msg(ball));
 if(ball.legalBalls&&(ball.legalBalls%6===0&&!['wide','noball'].includes(ball.type)||G.inningsOver(ball))){
  const key={matchId:'demo',game:ball.game,innings:ball.innings,over:ball.over};
  const [t]=await Ball.aggregate([{$match:key},{$group:{_id:null,runs:{$sum:'$runs'}}}]);
  for(const p of await Pred.find({...key,status:'pending'})){p.points=G.points(p.bucket,t.runs);p.status='scored';await p.save();}
  broadcast({type:'leaderboard'});
 }
}
let started=false;
function startSimulator(){if(started)return;started=true;const loop=async()=>{try{await tick()}catch(e){console.error(e.message)}setTimeout(loop,2500)};loop();}

const app=express();app.use(helmet(),express.json({limit:'10kb'}),express.static('public'),rateLimit({windowMs:60000,limit:300}));
const fail=(res,code,error)=>res.status(code).json({error});
const session=u=>({token:jwt.sign({id:u.id,role:u.role,name:u.name},JWT_SECRET,{expiresIn:'12h'}),user:{_id:u.id,name:u.name,email:u.email,role:u.role}});
const auth=(req,res,next)=>{try{req.user=jwt.verify((req.headers.authorization||'').replace('Bearer ',''),JWT_SECRET);next()}catch{fail(res,401,'Please log in')}};
const demo=(req,res,next)=>req.params.id==='demo'?next():fail(res,404,'Match not found');
app.get('/api/health',(q,res)=>res.json({status:'ok'}));
app.post('/api/auth/signup',async(req,res)=>{const {name,email,password}=req.body||{};
 if(typeof name!=='string'||!name.trim()||typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<8)return fail(res,400,'Name, valid email and 8+ character password required');
 try{res.status(201).json(session(await User.create({name:name.trim(),email,passwordHash:await bcrypt.hash(password,10)})))}catch(e){e.code===11000?fail(res,409,'Email already registered'):fail(res,500,'Signup failed')}});
app.post('/api/auth/login',async(req,res)=>{const {email,password}=req.body||{};
 const u=typeof email==='string'&&await User.findOne({email:email.toLowerCase()});
 if(!u||typeof password!=='string'||!await bcrypt.compare(password,u.passwordHash))return fail(res,401,'Invalid email or password');res.json(session(u))});
const match=()=>({matchId:'demo',teams:G.TEAMS,status:'live',currentInnings:S.innings,totalRuns:S.totalRuns,totalWickets:S.totalWickets,legalBalls:S.legalBalls,target:S.target});
app.get('/api/matches',(q,res)=>res.json({matches:[match()]}));
app.get('/api/matches/:id',demo,(q,res)=>res.json(match()));
const since=n=>Ball.find({matchId:'demo',seq:{$gt:Number(n)||0}}).sort({seq:1}).lean();
app.get('/api/matches/:id/balls',demo,async(req,res)=>res.json({balls:await since(req.query.since)}));
app.post('/api/matches/:id/predictions',demo,auth,async(req,res)=>{const {innings,over,bucket}=req.body||{};
 const nextInnings=S.legalBalls===0&&S.seq===0;
 if(innings!==S.innings||!Number.isInteger(over)||over>20||over!==(nextInnings?1:lockedOver+1)||!G.BUCKETS.includes(bucket))return fail(res,409,'Only the next over is open for predictions');
 try{res.status(201).json(await Pred.create({userId:req.user.id,matchId:'demo',game:S.game,innings,over,bucket}))}catch(e){e.code===11000?fail(res,409,'You already predicted this over'):fail(res,500,'Could not save')}});
app.get('/api/matches/:id/predictions',demo,auth,async(req,res)=>res.json(await Pred.find({userId:req.user.id}).sort({_id:-1}).limit(20)));
app.get('/api/matches/:id/leaderboard',demo,async(q,res)=>res.json(await Pred.aggregate([{$match:{status:'scored'}},{$group:{_id:'$userId',points:{$sum:'$points'},correct:{$sum:{$cond:[{$eq:['$points',10]},1,0]}},total:{$sum:1}}},{$sort:{points:-1,correct:-1}},{$limit:10},{$lookup:{from:'users',localField:'_id',foreignField:'_id',as:'u'}},{$project:{points:1,correct:1,accuracy:{$round:[{$multiply:[{$divide:['$correct','$total']},100]},0]},name:{$first:'$u.name'}}}])));
app.get('/api/matches/:id/chat',demo,async(q,res)=>res.json((await Chat.find({matchId:'demo'}).sort({_id:-1}).limit(50)).reverse()));
const hits=new Map();
app.post('/api/matches/:id/chat',demo,auth,async(req,res)=>{const now=Date.now(),h=(hits.get(req.user.id)||[]).filter(t=>now-t<10000);
 if(h.length>=5)return fail(res,429,'Slow down: 5 messages per 10 seconds');hits.set(req.user.id,[...h,now]);
 const text=typeof req.body?.text==='string'?req.body.text.trim():'';
 if(!text||text.length>300)return fail(res,400,'Write 1 to 300 characters');
 if(G.abusive(text))return fail(res,422,'Keep it friendly. That message was not sent.');
 const c=await Chat.create({userId:req.user.id,name:req.user.name,matchId:'demo',text});broadcast({type:'chat',name:c.name,text,at:c.createdAt});res.status(201).json(c)});
app.post('/api/matches/:id/ask',demo,async(req,res)=>{const q=req.body?.question;if(typeof q!=='string'||!q.trim())return fail(res,400,'Ask a question');
 res.json({answer:G.answer(q,await Ball.find({matchId:'demo',game:S.game,innings:S.innings}).sort({seq:1}).lean())})});
app.post('/api/matches/:id/simulate',demo,auth,(req,res)=>{if(req.user.role!=='admin')return fail(res,403,'Admins only');startSimulator();res.json({status:'running'})});
app.use((e,q,res,n)=>{console.error(e.message);fail(res,e.status||500,'Request failed')});

const server=http.createServer(app);
new WebSocketServer({server,path:'/ws'}).on('connection',async(ws,req)=>{
 const p=new URL(req.url,'http://x').searchParams;
 if(p.get('matchId')!=='demo')return ws.close(1008,'Unknown match');
 ws.queue=[];clients.add(ws);ws.on('close',()=>clients.delete(ws));ws.on('error',()=>ws.terminate());
 try{let last=Number(p.get('since'))||0;
  for(const b of await since(last)){send(ws,msg(b));last=b.seq;}
  for(const m of ws.queue)if(m.type!=='ball'||m.seq>last)send(ws,m);
  ws.queue=null;}catch{ws.close(1011)}
});

(async()=>{await mongoose.connect(MONGO_URI);await Promise.all([User.init(),Ball.init(),Pred.init()]);
 const {ADMIN_EMAIL:e,ADMIN_PASSWORD:pw}=process.env;
 if(e&&pw)await User.updateOne({email:e.toLowerCase()},{name:'Admin',role:'admin',passwordHash:await bcrypt.hash(pw,10)},{upsert:true});
 const l=await Ball.findOne({matchId:'demo'}).sort({seq:-1}).lean();
 if(l){S={game:l.game,innings:l.innings,totalRuns:l.totalRuns,totalWickets:l.totalWickets,legalBalls:l.legalBalls,target:l.target,seq:l.seq,striker:l.striker,other:l.other};lockedOver=l.over;}
 server.listen(PORT,()=>console.log('http://localhost:'+PORT));startSimulator();})().catch(e=>{console.error(e);process.exit(1)});
