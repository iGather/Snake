/* Snakes and Ladders Dash: game loop, drawing and input. The board itself is in board.js. */
const menu=document.getElementById('menu'),menuTitle=document.getElementById('menuTitle');
const acts=document.getElementById('acts'),a1=document.getElementById('a1'),a2=document.getElementById('a2');
const cv=document.getElementById('c'),x=cv.getContext('2d'),msg=document.getElementById('msg'),help=document.getElementById('help');
const { COLS, ROWS, END } = Board;
const S=60,STALL=.225;
// Each panel is a zoomed-in camera locked on the walker: 7 squares wide and 5 squares high.
const PW=560,PH=400,DIV=6,VIEWW=7*S,VIEWH=5*S,K=PW/VIEWW;
// squares per second; the faster levels also speed up as you climb
// Easy is 30% slower than Medium (2.4 x 0.7)
const SPEEDS={easy:()=>1.68,medium:()=>2.4,hard:p=>5+3*p,extreme:p=>7+5*p};
let diff='hard';
const speed=pl=>SPEEDS[diff](pl.pos/END);

// The board comes from board.js: ladders and snakes are objects of {startSquare: endSquare}.
const { ladders, snakes } = Board.build();

// Caterpillar boss: appears behind a player when they reach the midpoint and chases them, 1.44x their speed on every level (1.2 plus 20%).
// It only walks the normal squares, never ladders or snakes. If you slide down behind it, it turns round and comes back for you.
// It bites only when it is on your square (not while you are mid-slide or mid-climb), and a bite is game over.
const MID=250,BOSS_GAP=12,BOSS_MULT=1.44,WARN=30,BOSS_VIEW=40;

const COLORS=['#6a3fd1','#e8590c'];
let mode=0,cd=0,players=[],state='ready',time=0,last=null,best={},wonAt=0;

function centre(i){const r=Math.floor(i/COLS),c=i%COLS;return{x:(r%2?COLS-1-c:c)*S+S/2,y:(ROWS-1-r)*S+S/2}}
function walkPoint(p){const i=Math.min(Math.floor(p),END),a=centre(i),b=centre(Math.min(i+1,END)),f=p-i;return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}}
function snakePoint(a,b,t){const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,w=Math.sin(t*Math.PI*4)*11;return{x:a.x+dx*t-dy/d*w,y:a.y+dy*t+dx/d*w}}
function pointOf(pl){
  if(!pl.move)return walkPoint(pl.pos);
  const m=pl.move,a=centre(m.from),b=centre(m.to);
  return m.snake?snakePoint(a,b,m.t):{x:a.x+(b.x-a.x)*m.t,y:a.y+(b.y-a.y)*m.t};
}
function line(a,b,w,col){x.strokeStyle=col;x.lineWidth=w;x.lineCap='round';x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}
function dot(px,py,r,col){x.fillStyle=col;x.beginPath();x.arc(px,py,r,0,7);x.fill()}
function pill(txt,cx,y,col){x.font='bold 14px system-ui';x.textAlign='center';const w=x.measureText(txt).width+18;x.fillStyle=col;x.fillRect(cx-w/2,y,w,24);x.fillStyle='#fff';x.fillText(txt,cx,y+17)}
const curPos=pl=>pl.move?pl.move.from+(pl.move.to-pl.move.from)*pl.move.t:pl.pos;
function drawBoss(pl,i,alpha){
  const b=pl.boss;if(!b)return;
  const e=Math.min(1,b.age/.5);
  x.save();x.globalAlpha=alpha;
  for(let k=7;k>=1;k--){ // body segments trail behind the head, inching along
    const q=walkPoint(Math.min(END,Math.max(0,b.pos-b.dir*k*.55)));
    const inch=b.bitten?0:Math.sin(time*10-k*.8),cx=q.x,cy=q.y+16-Math.max(0,inch)*4,r=(11-k*.35)*e*(1+.08*inch);
    line({x:cx-4,y:cy+r*.5},{x:cx-6,y:cy+r+5},2.5,'#17324d');line({x:cx+4,y:cy+r*.5},{x:cx+6,y:cy+r+5},2.5,'#17324d');
    dot(cx,cy,r+2,'#17324d');dot(cx,cy,r,k%2?'#5fb336':'#86d44a');
  }
  const h=walkPoint(b.pos),hx=h.x,hy=h.y+14,hr=15*e;
  line({x:hx-6,y:hy-hr+3},{x:hx-12,y:hy-hr-9},2.5,'#17324d');line({x:hx+6,y:hy-hr+3},{x:hx+12,y:hy-hr-9},2.5,'#17324d');
  dot(hx-12,hy-hr-9,3.5,'#e8403f');dot(hx+12,hy-hr-9,3.5,'#e8403f');
  dot(hx,hy,hr+2,'#17324d');dot(hx,hy,hr,'#a6e865');
  dot(hx-6,hy-3,4.8*e,'#fff');dot(hx+6,hy-3,4.8*e,'#fff');dot(hx-5,hy-2,2.2,'#17324d');dot(hx+5,hy-2,2.2,'#17324d');
  x.strokeStyle='#17324d';x.lineWidth=2;x.lineCap='round';x.beginPath();x.arc(hx,hy+3,6,.15*Math.PI,.85*Math.PI);x.stroke();
  x.font='bold 12px system-ui';x.textAlign='center';x.lineJoin='round';x.lineWidth=3;x.strokeStyle='#17324d';
  const label=mode===2?`P${i+1} CATERPILLAR`:'CATERPILLAR';
  x.strokeText(label,hx,hy-hr-18);x.fillStyle='#fff';x.fillText(label,hx,hy-hr-18);
  x.restore();
}
const eff=p=>Math.round(p.move&&!p.move.snake?p.move.to:p.pos);

function figure(pl,i,ghost){
  const p=pointOf(pl),off=mode===2?(i?11:-11):0,hurt=pl.stall>0;
  const step=state==='play'&&!pl.move&&!hurt?Math.sin(time*14+i)*6:hurt?0:4;
  x.save();x.globalAlpha=ghost?.4:1;x.translate(p.x+off,p.y+20);
  if(hurt)x.rotate(Math.sin(time*90)*.3);
  line({x:0,y:-14},{x:-step,y:0},4,'#17324d');line({x:0,y:-14},{x:step,y:0},4,'#17324d');
  line({x:0,y:-26},{x:0,y:-13},10,COLORS[i]);dot(0,-34,8,hurt?'#ff6b6b':'#ffcf9f');
  x.restore();
  x.globalAlpha=ghost?.55:1;
  if(hurt){x.fillStyle='#c0152f';x.font='bold 18px system-ui';x.textAlign='center';x.fillText('!',p.x+off+16,p.y-8)}
  if(mode===2){x.fillStyle=COLORS[i];x.font='bold 12px system-ui';x.textAlign='center';x.fillText(ghost?`P${i+1} ghost`:'P'+(i+1),p.x+off,p.y-26)}
  x.globalAlpha=1;
}

// Warning: a strip down the left edge (you at the top, the boss climbing up from 40 squares behind)
// and a red border that pulses faster the closer the boss gets.
function bossWarning(me,i,x0,y0){
  const g=me.pos-me.boss.pos,near=Math.max(0,Math.min(1,(WARN-Math.abs(g))/WARN));
  const sx=x0+11,top=y0+62,len=PH-62-40;
  x.fillStyle='rgba(23,50,77,.7)';x.fillRect(sx-7,top-10,14,len+20);
  x.fillStyle='rgba(255,255,255,.35)';for(let k=0;k<=4;k++)x.fillRect(sx-7,top+len*k/4-.5,14,1);
  dot(sx,top,6,COLORS[i]);
  const by=top+len*Math.max(0,Math.min(1,g/BOSS_VIEW));
  dot(sx,by,8,'#17324d');dot(sx,by,6.5,near>.6?'#ff3b3b':'#d92350');dot(sx-2.5,by-1,1.6,'#ffe14d');dot(sx+2.5,by-1,1.6,'#ffe14d');
  if(near>0){
    const a=near*(.4+.3*Math.sin(time*(6+10*near)));
    for(let k=0;k<4;k++){x.strokeStyle=`rgba(217,35,80,${a*(1-k/4)})`;x.lineWidth=8;x.strokeRect(x0+4+k*8,y0+4+k*8,PW-8-k*16,PH-8-k*16)}
  }
}
// draws one panel: player i's walker stays in the middle, the rival shows as a ghost
function drawPanel(i,x0,y0){
  const me=players[i],cx=me.cx,cy=me.cy,hw=VIEWW/2+S,hh=VIEWH/2+S;
  const seen=(a,b)=>Math.max(a.y,b.y)>cy-hh&&Math.min(a.y,b.y)<cy+hh&&Math.max(a.x,b.x)>cx-hw&&Math.min(a.x,b.x)<cx+hw;
  x.save();x.beginPath();x.rect(x0,y0,PW,PH);x.clip();
  x.fillStyle='#0f2236';x.fillRect(x0,y0,PW,PH);
  x.translate(x0+PW/2,y0+PH/2);x.scale(K,K);x.translate(-cx,-cy);
  for(let n=0;n<=END;n++){
    const p=centre(n);if(!seen(p,p))continue;
    x.fillStyle=n===END?'#ffd23f':n%2?'#f4f7fb':'#dbe6f1';
    x.fillRect(p.x-S/2,p.y-S/2,S,S);
    if(n in ladders){x.fillStyle='#8fdc97';x.fillRect(p.x-S/2,p.y-S/2,S,S)}
    if(n in snakes){x.fillStyle='#ff9d94';x.fillRect(p.x-S/2,p.y-S/2,S,S)}
    x.fillStyle='#17324d';x.font='11px system-ui';x.textAlign='left';x.fillText(n+1,p.x-26,p.y-17);
    if(n===END){x.textAlign='center';x.font='bold 13px system-ui';x.fillText('FINISH',p.x,p.y+5)}
  }
  x.globalAlpha=.7;
  for(const k in ladders){
    const a=centre(+k),b=centre(ladders[k]);if(!seen(a,b))continue;
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),ox=-dy/d*9,oy=dx/d*9;
    for(const s of[-1,1])line({x:a.x+ox*s,y:a.y+oy*s},{x:b.x+ox*s,y:b.y+oy*s},4,'#8a5a2b');
    for(let t=10;t<d;t+=16){const m={x:a.x+dx*t/d,y:a.y+dy*t/d};line({x:m.x-ox,y:m.y-oy},{x:m.x+ox,y:m.y+oy},3,'#8a5a2b')}
  }
  for(const k in snakes){
    const a=centre(+k),b=centre(snakes[k]);if(!seen(a,b))continue;
    x.strokeStyle='#2e8b57';x.lineWidth=9;x.beginPath();
    for(let n=0;n<=30;n++){const q=snakePoint(a,b,n/30);n?x.lineTo(q.x,q.y):x.moveTo(q.x,q.y)}
    x.stroke();dot(a.x,a.y,11,'#2e8b57');dot(a.x-4,a.y-3,2.5,'#fff');dot(a.x+4,a.y-3,2.5,'#fff');
  }
  x.globalAlpha=1;
  const here=Math.round(me.pos);
  if(state==='play'&&!me.move&&(here in ladders||here in snakes)){x.strokeStyle=COLORS[i];x.lineWidth=3;const c=centre(here);x.strokeRect(c.x-28,c.y-28,56,56)}
  players.forEach((pl,j)=>drawBoss(pl,j,j===i?1:.3));
  players.forEach((pl,j)=>{if(j!==i)figure(pl,j,true)});
  figure(me,i,false);
  x.restore();
  if(me.caught){x.fillStyle='rgba(192,21,47,.4)';x.fillRect(x0,y0,PW,PH)}
  // heads-up display for this panel
  if(mode===1)pill(`Square ${Math.round(me.pos)+1} of ${END+1}`,x0+PW/2,y0+6,'#17324d');
  else{
    pill(`P${i+1}  ${i?'M':'Z'} key  ·  sq ${Math.round(me.pos)+1}`,x0+150,y0+6,COLORS[i]);
    // when the rival's ghost is outside this view, point at it
    const rival=players[1-i],rp=pointOf(rival),gap=eff(rival)-eff(me),sx=(rp.x-cx)*K,sy=(rp.y-cy)*K;
    if(Math.abs(sx)>PW/2-12||Math.abs(sy)>PH/2-12){
      const t=Math.min((PW/2-26)/Math.max(Math.abs(sx),1),(PH/2-26)/Math.max(Math.abs(sy),1)),ax=x0+PW/2+sx*t,ay=y0+PH/2+sy*t,ang=Math.atan2(sy,sx);
      x.fillStyle=COLORS[1-i];x.beginPath();x.arc(ax,ay,13,0,7);x.fill();
      x.beginPath();x.moveTo(ax+Math.cos(ang)*21,ay+Math.sin(ang)*21);x.lineTo(ax+Math.cos(ang+2.3)*12,ay+Math.sin(ang+2.3)*12);x.lineTo(ax+Math.cos(ang-2.3)*12,ay+Math.sin(ang-2.3)*12);x.fill();
      x.fillStyle='#fff';x.font='bold 12px system-ui';x.textAlign='center';x.fillText('P'+(2-i),ax,ay+4);
      pill(gap>=0?`P${2-i} ghost is ${gap} squares ahead`:`P${2-i} ghost is ${-gap} squares behind`,x0+PW/2,gap>=0?y0+38:y0+PH-30,COLORS[1-i]);
    }
  }
  const bs=me.boss;
  if(bs&&!bs.bitten){const g=Math.round(me.pos-bs.pos);pill(`BOSS ${g>=0?g+' behind':-g+' ahead'}`,x0+PW-75,y0+6,Math.abs(g)<15?'#c0152f':'#8e1537')}
  if(bs&&!bs.bitten&&state==='play')bossWarning(me,i,x0,y0);
}
function overlay(i,x0){
  const pl=players[i],count=state==='count',t=count?(cd<.9?'READY':'SET'):(state==='play'&&time<.7?'GO!':''),mx=x0+PW/2;
  x.textAlign='center';x.lineJoin='round';x.lineWidth=10;x.strokeStyle='#17324d';
  if(t){
    if(count){x.fillStyle='rgba(23,50,77,.55)';x.fillRect(x0,0,PW,PH)}
    x.font='bold 72px system-ui';x.strokeText(t,mx,PH/2+20);x.fillStyle=t==='GO!'?'#8fdc97':'#ffd23f';x.fillText(t,mx,PH/2+20);
  }else if(pl&&state==='play'&&pl.alert>0){
    const sub=`It's after ${mode===2?'P'+(i+1):'you'}. Climb to stay ahead!`;
    x.font='bold 46px system-ui';x.strokeText('CATERPILLAR!',mx,PH/2-10);x.fillStyle='#a6e865';x.fillText('CATERPILLAR!',mx,PH/2-10);
    x.font='bold 20px system-ui';x.lineWidth=6;x.strokeText(sub,mx,PH/2+22);x.fillStyle='#fff';x.fillText(sub,mx,PH/2+22);
  }
}
function draw(){
  x.clearRect(0,0,cv.width,cv.height);
  if(mode===1)drawPanel(0,0,0);
  else{drawPanel(0,0,0);drawPanel(1,PW+DIV,0);x.fillStyle='#17324d';x.fillRect(PW,0,DIV,PH)}
  (mode===2?[0,PW+DIV]:[0]).forEach((x0,i)=>overlay(i,x0));
}

function start(m){
  mode=m;players=Array.from({length:m},()=>({pos:0,move:null,stall:0,cx:0,cy:0,boss:null,alert:0,caught:false}));
  cv.width=m===2?PW*2+DIV:PW;cv.height=PH;
  for(const pl of players){const q=pointOf(pl);pl.cx=q.x;pl.cy=q.y}
  menu.hidden=true;state='count';cd=0;time=0;msg.textContent='Get ready…';
  document.getElementById('main').classList.toggle('wide',m===2);
  acts.hidden=false;acts.classList.toggle('two',m===2);a2.hidden=m===1;
  a1.textContent=m===1?'ACTION  ·  Space':'P1  ·  Z';a2.textContent='P2  ·  M';
  help.textContent=m===1?'Press Space on a green ladder square to climb. Miss it and the next square is a snake. Press anywhere else and you stumble. Look ahead: the first ladder is not always the best one. At square 250 a caterpillar starts chasing you. If it catches you, game over!':'Split screen: P1 presses Z, P2 presses M. Your rival shows as a ghost. Hit your key on a green ladder square to climb. Miss it and the next square is a snake. Press anywhere else and you stumble. Look ahead: the first ladder is not always the best one. At square 250 your own caterpillar starts chasing you. If it catches you, you are out!';
}
// Scoreboard: name + time, top 10 per mode+difficulty, stored server-side in scores.json
let savedName='';

async function fetchScores(m,d){
  try{
    const r=await fetch(`/api/scores?mode=${m}&diff=${encodeURIComponent(d)}`);
    return await r.json();
  }catch{return[];}
}

async function postScore(name,m,d,t){
  try{
    await fetch('/api/scores',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mode:m,diff:d,time:t})});
  }catch{}
}

function showScoreboard(m=1,d=diff){
  document.getElementById('scoreboard-mode').textContent=`Mode ${m} &middot; ${d}`;
  document.getElementById('scoreboard-list').textContent='Loading…';
  document.getElementById('scoreboard').hidden=false;
  menu.hidden=true;acts.hidden=true;
  fetchScores(m,d).then(list=>{
    const container=document.getElementById('scoreboard-list');
    container.innerHTML='';
    if(!list.length){container.textContent='No scores yet — be the first!';return;}
    list.forEach((s,i)=>{
      const row=document.createElement('div');
      row.innerHTML=`<span class="rank">${i+1}.</span><span class="name">${escapeHtml(s.name)}</span><span class="time">${s.time.toFixed(1)}s</span>`;
      container.appendChild(row);
    });
  });
}

function hideScoreboard(){document.getElementById('scoreboard').hidden=true;menu.hidden=false;acts.hidden=false;}

function escapeHtml(t){return t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[c]));}

function showSaveScore(t){
  document.getElementById('final-time').textContent=t;
  document.getElementById('final-mode').textContent=diff;
  document.getElementById('player-name').value=savedName||'';
  document.getElementById('save-score').hidden=false;
  menu.hidden=true;acts.hidden=true;
  document.getElementById('player-name').focus();
}

function submitScore(){
  const name=document.getElementById('player-name').value.trim();
  if(!name){document.getElementById('player-name').focus();return;}
  savedName=name;
  const t=parseFloat(document.getElementById('final-time').textContent);
  postScore(name,mode,diff,t).then(()=>{
    document.getElementById('save-score').hidden=true;
    menu.hidden=false;acts.hidden=false;
    document.getElementById('msg').textContent='Score saved!';
  });
}

const who=i=>mode===1?'You':'P'+(i+1);
function press(i){
  const pl=players[i];
  if(state!=='play'||!pl||pl.move||pl.stall>0)return;
  const sq=Math.round(pl.pos),snake=sq in snakes,to=snake?snakes[sq]:ladders[sq];
  if(to===undefined){pl.stall=STALL;msg.textContent=`${who(i)} stumbled!`;return}
  pl.move={from:sq,to,t:0,snake};
  msg.textContent=snake?`${who(i)}: a snake! Sliding back…`:`${who(i)} climbs!`;
}
function bossStep(pl,i,dt){
  if(!pl.boss){
    if(pl.pos>=MID){pl.boss={pos:MID-BOSS_GAP,dir:1,age:0,bitten:false};pl.alert=1.8;
      msg.textContent=mode===1?'The caterpillar is after you!':`P${i+1}'s caterpillar is out!`}
    return;
  }
  const b=pl.boss;b.age+=dt;if(b.bitten||b.age<.6)return;
  const pp=curPos(pl),d=pp-b.pos;
  if(d)b.dir=Math.sign(d);
  b.pos+=Math.sign(d)*Math.min(Math.abs(d),BOSS_MULT*speed(pl)*dt);
  // it only bites when it is on your square, never while you are mid-slide or mid-climb
  if(!pl.move&&Math.abs(pl.pos-b.pos)<=.6){b.bitten=true;pl.caught=true}
}
function step(dt){
  time+=dt;
  players.forEach((pl,i)=>{
    pl.alert=Math.max(0,pl.alert-dt);
    if(pl.stall>0)pl.stall=Math.max(0,pl.stall-dt);
    else if(pl.move){pl.move.t+=dt/.5;if(pl.move.t>=1){pl.pos=pl.move.to;pl.move=null}}
    else pl.pos=Math.min(pl.pos+speed(pl)*dt,END);
    bossStep(pl,i,dt);
  });
  const c=players.findIndex(p=>p.caught);
  if(c>=0){
    state='won';wonAt=performance.now();
    msg.textContent=mode===1?`GAME OVER! The caterpillar caught you at square ${Math.round(players[0].pos)+1}.`:`Player ${2-c} wins! P${c+1} was caught by the caterpillar.`;
    menuTitle.textContent=msg.textContent;menu.hidden=false;msg.innerHTML='&nbsp;';
    return;
  }
  const w=players.findIndex(p=>p.pos>=END&&!p.move);
  if(w>=0){
    state='won';wonAt=performance.now();
    if(mode===1){
      best[diff]=Math.min(best[diff]??Infinity,time);
      msg.textContent=`You made it in ${time.toFixed(1)}s on ${diff}. Best: ${best[diff].toFixed(1)}s`;
      showSaveScore(time.toFixed(1));
      return;
    }
    msg.textContent=`Player ${w+1} wins in ${time.toFixed(1)}s (${diff})!`;
    menuTitle.textContent=msg.textContent;menu.hidden=false;msg.innerHTML='&nbsp;';
  }
}
function frame(now){
  const dt=last===null?0:Math.min((now-last)/1000,.05);last=now;
  if(state==='count'){cd+=dt;if(cd>=1.8){state='play';time=0;msg.textContent='Go!'}}
  if(state==='play'){
    step(dt);
  }
  for(const pl of players){const q=pointOf(pl),k=1-Math.exp(-dt*(pl.move?7:22));pl.cx+=(q.x-pl.cx)*k;pl.cy+=(q.y-pl.cy)*k}
  if(players.length)draw();else{x.fillStyle='#dbe6f1';x.fillRect(0,0,cv.width,cv.height)}
  requestAnimationFrame(frame);
}
addEventListener('keydown',e=>{
  const k=e.key===' '?' ':e.key.toLowerCase();
  if(![' ','z','m'].includes(k))return;
  e.preventDefault();if(e.repeat)return;
  if(state==='won'&&performance.now()-wonAt>800){start(mode);return}
  if(mode===1&&k===' ')press(0);
  else if(mode===2&&k==='z')press(0);
  else if(mode===2&&k==='m')press(1);
});
addEventListener('keyup',e=>{if(e.key===' ')e.preventDefault()});
for(const [id,m] of [['b1',1],['b2',2]])document.getElementById(id).addEventListener('click',e=>{start(m);e.currentTarget.blur();window.focus()});
document.getElementById('b3').addEventListener('click',e=>{showScoreboard();e.currentTarget.blur();window.focus()});
document.getElementById('close-scoreboard').addEventListener('click',hideScoreboard);
document.getElementById('submit-score').addEventListener('click',submitScore);
document.getElementById('player-name').addEventListener('keydown',e=>{if(e.key==='Enter')submitScore()});
for(const [id,i] of [['a1',0],['a2',1]])document.getElementById(id).addEventListener('pointerdown',e=>{e.preventDefault();press(i)});
document.getElementById('seg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;diff=b.dataset.d;
  for(const o of b.parentNode.children)o.setAttribute('aria-pressed',o===b);b.blur()});
cv.addEventListener('click',()=>{if(mode===1)press(0)});
requestAnimationFrame(frame);
