const $=id=>document.getElementById(id), api='/api/matches/demo';
let token=localStorage.token, last=0, balls=[];
const li=(list,t,top)=>{const e=document.createElement('li');e.textContent=t;$(list)[top?'prepend':'append'](e);return e};
async function call(url,body){$('error').textContent='';
 const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token&&{Authorization:'Bearer '+token})},body:body&&JSON.stringify(body)});
 const d=await r.json();if(!r.ok){$('error').textContent=d.error;throw new Error(d.error)}return d}
function show(b){last=b.seq;balls.push(b);balls=balls.slice(-6);const bat=b.innings===1?'IND':'AUS';
 $('teams').textContent=`IND v AUS, innings ${b.innings}: ${bat} batting`;$('score').textContent=`${b.totalRuns}/${b.totalWickets}`;
 $('info').textContent=`${Math.floor(b.legalBalls/6)}.${b.legalBalls%6} overs, run rate ${(b.legalBalls?b.totalRuns*6/b.legalBalls:0).toFixed(2)}`+(b.target?`, ${Math.max(0,b.target-b.totalRuns)} needed from ${120-b.legalBalls}`:'');
 $('recent').textContent='Last 6: '+balls.map(x=>x.wicket?'W':x.runs).join('  ');
 li('feed',`${b.over}.${b.ball} ${b.commentary}`,true);if($('feed').children.length>100)$('feed').lastChild.remove()}
function chat(m){li('chat',`${m.name} (${new Date(m.at||m.createdAt).toLocaleTimeString()}): ${m.text}`);$('chat').scrollTop=1e9}
async function boards(){const l=await call(api+'/leaderboard');$('leaders').textContent='';l.forEach(u=>li('leaders',`${u.name}: ${u.points} pts, ${u.correct} correct, ${u.accuracy}%`));
 if(token){const p=await call(api+'/predictions');$('mine').textContent='';p.forEach(x=>li('mine',`Over ${x.over}: ${x.bucket}, ${x.status}, ${x.points} pts`))}}
function connect(){const ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws?matchId=demo&since=${last}`);
 ws.onopen=()=>$('conn').textContent='● Live';ws.onclose=()=>{$('conn').textContent='Reconnecting';setTimeout(connect,1500)};
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='ball'&&m.seq>last)show(m);if(m.type==='chat')chat(m);if(m.type==='leaderboard')boards()}}
async function sign(kind){const d=await call('/api/auth/'+kind,{name:$('name').value,email:$('email').value,password:$('password').value});token=localStorage.token=d.token;$('who').textContent='Logged in as '+d.user.name;boards()}
$('signup').onclick=()=>sign('signup');$('login').onclick=()=>sign('login');
$('logout').onclick=()=>{localStorage.removeItem('token');location.reload()};
document.querySelectorAll('.pick').forEach(b=>b.onclick=async()=>{const all=(await call(api+'/balls?since='+Math.max(0,last-1))).balls,l=all.at(-1),m=await call(api);
 const over=l&&l.innings===m.currentInnings?l.over+1:1;await call(api+'/predictions',{innings:m.currentInnings,over,bucket:b.textContent});boards()});
$('sendChat').onclick=async()=>{await call(api+'/chat',{text:$('text').value});$('text').value=''};
$('ask').onclick=async()=>$('answer').textContent=(await call(api+'/ask',{question:$('question').value})).answer;
if(token)$('who').textContent='Logged in';
call(api+'/chat').then(c=>c.forEach(chat));boards();connect();
