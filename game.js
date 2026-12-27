const TEAMS=['IND','AUS'];
const fresh=()=>({game:1,innings:1,totalRuns:0,totalWickets:0,legalBalls:0,target:null,seq:0,striker:1,other:2});
const over=s=>s.innings>2;
function nextBall(p,rnd=Math.random){
 let s={...p};
 const done=s.totalWickets>=10||s.legalBalls>=120||(s.target&&s.totalRuns>=s.target);
 if(done){const first=s.innings===1;s={...fresh(),seq:s.seq,game:first?s.game:s.game+1,innings:first?2:1,target:first?s.totalRuns+1:null};}
 const table=[['run',0,32],['run',1,30],['run',2,9],['run',3,1],['run',4,11],['run',6,6],['wicket',0,5],['wide',1,3],['noball',1,1],['bye',1,1],['legbye',1,1]];
 let r=rnd()*100,o=table[0];for(const t of table){if((r-=t[2])<0){o=t;break;}}
 const [type,runs]=o, legal=type!=='wide'&&type!=='noball', wicket=type==='wicket';
 const ball={game:s.game,innings:s.innings,seq:s.seq+1,over:Math.floor(s.legalBalls/6)+1,ball:s.legalBalls%6+1,type,runs,
  extras:['wide','noball','bye','legbye'].includes(type)?runs:0,wicket,batter:s.striker,batterRuns:type==='run'?runs:0,target:s.target};
 s.seq++;s.totalRuns+=runs;s.legalBalls+=legal?1:0;
 if(wicket){s.totalWickets++;s.striker=Math.max(s.striker,s.other)+1;}
 else if(type!=='wide'&&type!=='noball'&&runs%2)[s.striker,s.other]=[s.other,s.striker];
 if(legal&&s.legalBalls%6===0)[s.striker,s.other]=[s.other,s.striker];
 Object.assign(ball,{totalRuns:s.totalRuns,totalWickets:s.totalWickets,legalBalls:s.legalBalls,striker:s.striker,other:s.other});
 const text={run:['No run.','One run.','Two runs.','Three runs.','FOUR!','','SIX!'][runs],wicket:'WICKET!',wide:'Wide ball.',noball:'No-ball.',bye:'A bye.',legbye:'A leg bye.'};
 ball.commentary=text[type];
 return {ball,state:s};
}
const inningsOver=b=>b.totalWickets>=10||b.legalBalls>=120||(!!b.target&&b.totalRuns>=b.target);
const BUCKETS=['0-5','6-10','11+'];
const bucketOf=n=>n<=5?'0-5':n<=10?'6-10':'11+';
const points=(pick,runs)=>[10,3,0][Math.abs(BUCKETS.indexOf(pick)-BUCKETS.indexOf(bucketOf(runs)))];
const abusive=t=>/\b(idiot|stupid|moron|bastard|fuck\w*|shit\w*|chutiya|madarchod|bhenchod|kill (you|u)|hate (you|u))\b/i.test(t);
function answer(q,balls){
 const no="I don't have enough match data to answer that question accurately.";
 const l=balls.at(-1);if(!l)return no;
 q=q.toLowerCase();const bat=TEAMS[l.innings-1],rr=l.legalBalls?(l.totalRuns*6/l.legalBalls).toFixed(2):'0.00';
 if(/top scorer|most runs/.test(q)){const m={};for(const b of balls)m[b.batter]=(m[b.batter]||0)+b.batterRuns;
  const max=Math.max(...Object.values(m));return `Top score this innings: ${Object.keys(m).filter(k=>m[k]===max).map(k=>bat+' Batter '+k).join(', ')} with ${max}.`;}
 if(/wicket/.test(q))return `${bat} have lost ${l.totalWickets} wickets.`;
 if(/run rate/.test(q))return `Current run rate: ${rr}.`;
 if(/required|need|target/.test(q))return l.target?`${bat} need ${Math.max(0,l.target-l.totalRuns)} runs from ${120-l.legalBalls} balls.`:'There is no target in the first innings.';
 if(/sixes/.test(q))return `Sixes this innings: ${balls.filter(b=>b.type==='run'&&b.runs===6).length}.`;
 if(/batting/.test(q))return `${bat} are batting.`;
 if(/summar|score/.test(q))return `${bat} are ${l.totalRuns}/${l.totalWickets} after ${Math.floor(l.legalBalls/6)}.${l.legalBalls%6} overs, run rate ${rr}.`;
 return no;
}
module.exports={TEAMS,fresh,nextBall,inningsOver,BUCKETS,points,abusive,answer,over};
