'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine');
const R = require('../js/run');
const C = require('../js/content');
function hand(pl,en,mods={},turn='player',em={}) {
  const s=E.createGame({rows:7,cols:7,deployRows:2,armies:{player:{},enemy:{}},mods:{player:mods,enemy:em},seed:12});
  for(const [side,list] of [['player',pl],['enemy',en]]) list.forEach(([type,r,c,opts={}],i)=>{
    const p={id:(side==='player'?'p':'e')+i,owner:side,type,r,c,alive:true,revealed:false,seen:null,mask:null,moved:false,movedFar:false,far:0,steps:0,lastFrom:null,quirks:[],moveOnce:0,kills:0,unit:(side==='player'?'u':'v')+i,...opts};
    s.pieces.push(p); s.armies[side][type]=(s.armies[side][type]||0)+1;
  });
  s.phase='battle';s.turn=turn;return s;
}
const p=(s,id)=>E.byId(s,id);
function move(s,id,r,c) { const m=E.legalMoves(s,s.turn).find(x=>x.pieceId===id&&x.r===r&&x.c===c);assert.ok(m,'legal fixture move');return m; }
const mv=(s,id,r,c)=>E.applyMove(s,move(s,id,r,c));
function setup(ids){const r=R.newRun({seed:5,start:'kennel'});for(const id of ids)R.giveRelic(r,id);R.enterNode(r,r.map.rows[0][0].id);R.beginFight(r);return r;}
test('Surveyor: clearing a trap produces a truthful comparison without revealing identity',()=>{
  const s=hand([['sapper',4,3],['banner',6,0],['major',5,1]],[['mine',3,3],['warlord',3,4],['banner',0,0],['runner',2,0]],{surveyorsChain:1});
  const ev=mv(s,'p0',3,3);assert.ok(ev.fired.some(x=>x.rule==='surveyorsChain'));assert.ok(s.facts.player.e1.includes('runner'));assert.equal(p(s,'e1').revealed,false);
});
test('Cartridge: fallen low rank banks a single adjacent step for another soldier',()=>{
  const s=hand([['runner',4,3],['runner',5,1],['banner',6,0]],[['warlord',3,3],['banner',0,0],['runner',2,1]],{emptyCartridge:1});
  mv(s,'p0',3,3);mv(s,'e2',2,2);
  const targets=E.ACTIONS.emptyCartridge.targets(E.viewFor(s,'player'),'player');assert.ok(targets.length);assert.ok(targets.every(x=>x.by==='p1'));
  assert.ok(E.useAction(s,'player','emptyCartridge',targets[0]));assert.equal(s.turn,'player');assert.equal(E.canAction(s,'player','emptyCartridge'),false);
});
test('Muster: actual reserve arrival on own turn persists to next turn and stacks',()=>{
  const s=hand([['runner',4,3],['major',6,2],['banner',6,0]],[['warlord',3,3],['banner',0,0],['runner',2,1]],{secondMuster:2,reserveBattalion:1});
  s.reserveRoster=[{unit:'reserve',type:'runner',quirks:[]}];mv(s,'p0',3,3);assert.ok(s.pieces.some(x=>x.unit==='reserve'&&x.alive));mv(s,'e2',2,2);
  assert.ok(E.canAction(s,'player','secondMuster'));const ev=E.useAction(s,'player','secondMuster','p1');assert.ok(ev);assert.equal(p(s,'p1').combatMark.secondMuster,2);assert.equal(ev.fired.find(x=>x.rule==='secondMuster').data.rank,2);assert.equal(E.canAction(s,'player','secondMuster'),false);
});
test('Psalter: real Drowned revival heals run sanity, stacks and remembers payment',()=>{
  const r=setup(['tide_stained_psalter','tide_stained_psalter']);
  const g=hand([['runner',4,3,{quirks:['drowned'],unit:r.army.find(x=>x.type==='runner').uid}],['banner',6,0],['major',5,5]],[['warlord',3,3],['assassin',5,3,{revealed:true,seen:'start'}],['banner',0,0]],{tidePsalter:2,drowned:1,secondMuster:1});
  r.fight.game=g;mv(g,'p0',3,3);const q=p(g,'p0'),a=p(g,'e1');assert.ok(q.alive&&q.combatMark.psalterReturned);assert.equal(g.memo.player.secondMuster,undefined);
  a.r=q.r-1;a.c=q.c;g.turn='player';r.sanity=20;g.sanity={n:20,max:r.maxSanity};const ev=R.playerMove(r,move(g,'p0',a.r,a.c));assert.equal(r.sanity,30);assert.equal(ev.fired.find(x=>x.rule==='tidePsalter').data.amount,10);assert.equal(q.combatMark.psalterPaid,true);
  q.alive=false;E.enterPiece(g,'player','p0',{at:[6,3]});assert.equal(q.combatMark.psalterPaid,true);
});
test('Broken Spring: transfer consumes the earned full-steam bonus move',()=>{
  const s=hand([['warlord',4,3,{steam:E.STEAM_FULL}],['captain',4,4,{steam:0}],['banner',6,0]],[['runner',3,3],['banner',0,0],['major',2,1]],{brokenSpring:1,steam:true,engines:['warlord','captain']});
  mv(s,'p0',3,3);assert.equal(s.extra.player.src,'steam');assert.ok(E.useAction(s,'player','brokenSpring','p1'));assert.equal(s.turn,'enemy');assert.ok(!s.extra.player);assert.ok(p(s,'p1').steam>=1);
});
test('Chalk: trap clear and counterattack consumes mark for stacked attack rank',()=>{
  const s=hand([['mine',4,3],['warlord',5,3],['banner',6,0]],[['sapper',3,3],['banner',0,0],['major',4,4]],{watchChalk:2},'enemy');
  mv(s,'e0',4,3);assert.ok(s.memo.player.watchChalk.length);const ev=mv(s,'p1',4,3);assert.equal(p(s,'p1').combatMark.watchChalk,2);assert.equal(ev.fired.find(x=>x.rule==='watchChalk'&&x.data.kind==='claimed').data.rank,2);assert.ok(!s.memo.player.watchChalk?.length);
});
test('Letter: enemy withdrawal yields a truthful comparison without exposing identity',()=>{
  const s=hand([['warlord',4,3],['banner',6,0],['major',5,1]],[['seer',3,3,{withdraws:1,withdrawFrom:['withdraw']}],['captain',3,4],['banner',0,0]],{unpostedLetter:1},'enemy');
  const ev=mv(s,'e0',4,3);assert.ok(ev.fired.some(x=>x.rule==='unpostedLetter'));assert.ok(s.facts.player.e1.includes('runner'));assert.equal(p(s,'e1').revealed,false);
});
test('Clerk: identified assassination unlocks training on victory; exact cost and one use',()=>{
  const r=setup(['clerks_carbon']);const g=hand([['assassin',4,3,{unit:r.army.find(x=>x.type==='assassin')?.uid||r.army[0].uid}],['banner',6,0],['major',5,5]],[['warlord',3,3,{revealed:true,seen:'start'}],['banner',0,0],['runner',1,4]],{});
  r.fight.game=g;r.sanity=25;R.playerMove(r,move(g,'p0',3,3));assert.equal(r.fight.clerkClaims,1);assert.ok(!r.catalogOwed?.clerk);g.phase='over';g.winner='player';g.reason='capture';R.endFight(r);assert.equal(r.catalogOwed.clerk,1);R.chooseReward(r,null);assert.ok(r.pending.clerkTraining);r.silver=100;assert.ok(R.chooseReward(r,0,0));assert.equal(r.silver,77);assert.equal(r.catalogOwed.clerk,0);assert.equal(r.screen,'map');
});
test('Rare encounters never repeat and ordinary events stay available',()=>{
  const r=R.newRun({seed:5,start:'kennel'});r.act=4;r.seenEvents=['unclaimedDispatch'];assert.ok(R.eventPool(r).length);assert.ok(R.eventPool(r).every(e=>!e.rare));assert.equal(C.EVENTS.filter(e=>e.rare).length,2);
});
