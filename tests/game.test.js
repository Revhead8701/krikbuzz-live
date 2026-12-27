const test=require('node:test'),a=require('node:assert'),G=require('../game');
test('sequence, legal balls and wickets hold over 3000 deliveries',()=>{let s=G.fresh();for(let i=1;i<=3000;i++){const p=s,{ball,state}=G.nextBall(s);s=state;a.equal(ball.seq,i);a.ok(s.totalWickets<=10&&s.legalBalls<=120);
 if(ball.innings===p.innings&&ball.game===p.game)a.equal(s.legalBalls-p.legalBalls,['wide','noball'].includes(ball.type)?0:1);}});
test('prediction scoring',()=>{a.equal(G.points('0-5',4),10);a.equal(G.points('6-10',4),3);a.equal(G.points('11+',4),0)});
test('moderation',()=>{a.ok(G.abusive('you idiot'));a.ok(!G.abusive('What a great shot!'))});
test('grounded answers',()=>{a.match(G.answer('weather?',[]),/enough match data/);const {ball}=G.nextBall(G.fresh(),()=>0.99);a.match(G.answer('wickets?',[ball]),/lost 0/)});
