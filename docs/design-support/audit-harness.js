'use strict';
const B='/tmp/claude-0/-home-user/bf1afbb7-1a7a-57c8-89c7-96a526d66b46/scratchpad/base';
const Engine=require(B+'/js/engine.js'), Deduce=require(B+'/js/deduce.js'), AI=require(B+'/js/ai.js'), C=require(B+'/js/content.js'), Run=require(B+'/js/run.js');
const Sim=require(B+'/tools/playbot/sim.js');
const {INFO}=Engine;
let REC=null, inReal=false, lastChoice=null;
function ent(d){let h=0;for(const t in d)if(d[t]>0)h-=d[t]*Math.log2(d[t]);return h;}
function beliefEnt(g){const v=Engine.viewFor(g,'enemy');const b=Deduce.ofView(v);let h=0;for(const p of v.pieces)if(p.owner==='player'&&p.alive){h+=ent(Deduce.distOf(b,p));}return h;}
function playerBannerView(g){ // how well the player knows the horrors' banner
  const v=Engine.viewFor(g,'player');const b=Deduce.ofView(v);const eb=g.pieces.find(p=>p.owner==='enemy'&&p.type==='banner');
  if(!eb||!eb.alive)return null;const d=Deduce.distOf(b,v.pieces.find(p=>p.id===eb.id));
  let cands=0,row0=0;for(const p of v.pieces)if(p.owner==='enemy'&&p.alive){const dd=Deduce.distOf(b,p);if((dd.banner||0)>1e-9){cands++;if(p.r===0)row0++;}}
  return {p:d.banner||0,cands,row0};
}
const AIE=process.env.PROTO?require(__dirname+'/ai2.js'):AI;const oChoose0=AI.chooseMove;const oChoose=function(view,opts){return view.side==='enemy'&&process.env.PROTO?AIE.chooseMove(view,opts):oChoose0.call(AI,view,opts);};
AI.chooseMove=function(view,opts){
  const m=oChoose.apply(this,arguments);
  if(inReal&&m){
    const sc=AIE.scoreMoves(view,{noise:false});
    const me=sc.find(x=>x.m.pieceId===m.pieceId&&x.m.r===m.r&&x.m.c===m.c);
    const bestQuiet=Math.max(-99,...sc.filter(x=>!x.m.attack).map(x=>x.s));
    const best=Math.max(...sc.map(x=>x.s));
    let pB=0,pM=0,H=0,dq=null,tk=null;
    const b=Deduce.ofView(view);
    if(m.attack){const q=view.pieces.find(x=>x.id===m.attack);dq=Deduce.distOf(b,q);pB=dq.banner||0;pM=dq.mine||0;H=ent(dq);tk=q.revealed?q.type:null;}
    // missed sure kills on revealed weaker pieces / sure banner
    let sure=[];for(const x of sc)if(x.m.attack){const q=view.pieces.find(y=>y.id===x.m.attack);if(q.revealed){const e=AI.estimate(view,x.m.pieceId,x.m.attack,b);const at=view.pieces.find(y=>y.id===x.m.pieceId);if(e>=0.999)sure.push({att:at.type,def:q.type,id:x.m.attack});}}
    // assassin danger to my warlord after the move
    const wl=view.pieces.find(p=>p.owner==='enemy'&&p.alive&&p.type==='warlord'&&p.id===m.pieceId);
    let wlAssDanger=0;
    if(wl&&!m.attack){for(const q of view.pieces)if(q.owner==='player'&&q.alive&&Math.abs(q.r-m.r)+Math.abs(q.c-m.c)===1){const d=Deduce.distOf(b,q);wlAssDanger=Math.max(wlAssDanger,d.assassin||0);}}
    lastChoice={m,score:me?me.s:null,bestQuiet,best,pB,pM,H,dq,tk,sure,wlAssDanger,nMoves:sc.length,
      ptype:view.pieces.find(x=>x.id===m.pieceId).type,span:Math.abs(m.r-view.pieces.find(x=>x.id===m.pieceId).r)+Math.abs(m.c-view.pieces.find(x=>x.id===m.pieceId).c)};
  }
  return m;
};
const oSetup=AI.chooseSetup;
AI.chooseSetup=function(s,side,rng,opts){
  let first=null;const r2=()=>{const x=rng();if(first==null)first=x;return x;};
  const lay=oSetup.call(this,s,side,r2,opts);
  if(REC&&side==='enemy'){REC.setup={first,wall:!!(opts&&opts.wall),layout:lay.map(x=>[x.type,x.r,x.c]),cols:s.cols,lakes:s.lakeGrid.slice()};}
  return lay;
};
function aliveEnemyRunners(g){return g.pieces.filter(p=>p.owner==='enemy'&&p.type==='runner'&&p.alive).map(p=>p.id);}
const oEnemy=Run.enemyMove;
Run.enemyMove=function(run,rng){
  const g=run.fight.game;lastChoice=null;
  const h0=beliefEnt(g), r0=aliveEnemyRunners(g);
  const wl0=g.pieces.find(p=>p.owner==='enemy'&&p.type==='warlord'&&p.alive);
  inReal=true;let ev;try{ev=oEnemy.apply(this,arguments);}finally{inReal=false;}
  const h1=beliefEnt(g);
  const rec={turn:g.turnCount,act:!!(ev&&!ev.pieceId&&ev),learn:+(h0-h1).toFixed(3)};
  if(ev&&ev.pieceId){rec.type=ev.type;rec.span=Math.abs(ev.to[0]-ev.from[0])+Math.abs(ev.to[1]-ev.from[1]);
    if(ev.attack){rec.att=1;rec.defType=ev.attack.defType;rec.defWasRev=ev.attack.defWasRevealed;rec.res=ev.attack.result;}}
  else rec.actionId=ev&&ev.action?ev.action:(ev&&ev.id)||'action';
  if(lastChoice){rec.score=lastChoice.score;rec.bestQuiet=lastChoice.bestQuiet;rec.pB=lastChoice.pB;rec.pM=lastChoice.pM;rec.H=lastChoice.H;rec.tk=lastChoice.tk;
    rec.sure=lastChoice.sure.length;rec.sureTaken=lastChoice.m.attack?lastChoice.sure.some(x=>x.id===lastChoice.m.attack):false;rec.sureList=lastChoice.sure.map(x=>x.att+'>'+x.def);
    rec.wlAss=lastChoice.wlAssDanger;rec.dq=lastChoice.dq;}
  const r1=aliveEnemyRunners(g);for(const id of r0)if(r1.indexOf(id)<0)REC.mothDeaths.push(g.turnCount);
  if(wl0&&!wl0.alive)REC.wlDeath={turn:g.turnCount,how:'own-attack',by:rec.defType};
  REC.moves.push(rec);
  return ev;
};
const oPlayer=Run.playerMove;
Run.playerMove=function(run,move){
  const g=run.fight.game;const r0=aliveEnemyRunners(g);const wl0=g.pieces.find(p=>p.owner==='enemy'&&p.type==='warlord'&&p.alive);
  const ev=oPlayer.apply(this,arguments);
  const r1=aliveEnemyRunners(g);for(const id of r0)if(r1.indexOf(id)<0)REC.mothDeaths.push(g.turnCount);
  if(wl0&&!wl0.alive)REC.wlDeath={turn:g.turnCount,how:'player-attack',by:ev.type};
  // banner guard state after the player's move: is the enemy banner unguarded with a player piece near?
  const eb=g.pieces.find(p=>p.owner==='enemy'&&p.type==='banner'&&p.alive);
  if(eb){let guard=0,near=99;for(const p of g.pieces)if(p.alive){const d=Math.abs(p.r-eb.r)+Math.abs(p.c-eb.c);if(p.owner==='enemy'&&d===1&&INFO[p.type].mover)guard++;if(p.owner==='player'&&INFO[p.type].mover)near=Math.min(near,d);}
    REC.bannerState.push({turn:g.turnCount,guard,near});}
  if(g.turnCount===10||g.turnCount===20||g.turnCount===30){const k='pk'+g.turnCount;if(!REC[k])REC[k]=playerBannerView(g);}
  return ev;
};
const oBegin=Run.beginFight;
Run.beginFight=function(run){const r=oBegin.apply(this,arguments);const g=run.fight.game;REC.board=run.fight.board;REC.boss=run.fight.boss||null;REC.kind=run.fight.kind;
  REC.enemyArmy=Object.assign({},g.armies.enemy);REC.mothsStart=aliveEnemyRunners(g).length;REC.mods=Object.keys(g.mods.enemy).filter(k=>g.mods.enemy[k]&&!(Engine.MOD_DEFAULTS&&false));REC.pk0=playerBannerView(g);return r;};
function playOne(seed,floor,kind,node,cfg){
  REC={seed,floor,kind:null,moves:[],mothDeaths:[],bannerState:[],setup:null};
  const t=Sim.playFloorFight(seed,floor,kind,Object.assign({samples:2,depth:3,width:4},cfg||{}),node);
  REC.player=kind;REC.won=t.won;REC.reason=t.reason;REC.turns=t.turns;REC.timeout=t.timeout;REC.enemyDead=t.enemyDead;REC.myDead=t.myDead;REC.actions=t.fired;
  const out=REC;REC=null;return out;
}
module.exports={playOne};
