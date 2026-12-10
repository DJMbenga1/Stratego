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
test('The Sergeant’s Roll-Call Board: actual reserve arrival on own turn persists to next turn and stacks',()=>{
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
test('Rare encounters never repeat and ordinary events stay available',()=>{
  const r=R.newRun({seed:5,start:'kennel'});r.act=4;r.seenEvents=['unclaimedDispatch'];assert.ok(R.eventPool(r).length);assert.ok(R.eventPool(r).every(e=>!e.rare));assert.equal(C.EVENTS.filter(e=>e.rare).length,2);
});

test('Surveyor: skips a redundant comparison and reads a second eligible neighbour',()=>{
  const s=hand([['sapper',4,3],['banner',6,0],['major',5,1]],[['mine',3,3],['warlord',2,3],['captain',3,4],['banner',0,0]],{surveyorsChain:1});
  E.learn(s,'player','e1',E.TYPES.filter(t=>!E.INFO[t].mover||E.INFO[t].rank<4),'old');
  const ev=mv(s,'p0',3,3);assert.equal(ev.fired.find(x=>x.rule==='surveyorsChain').ids[0],'e2');assert.equal(s.memo.player.surveyorsChain,1);
});
test('Surveyor: no eligible adjacent mover does not consume the charge',()=>{
  const s=hand([['sapper',4,3],['banner',6,0],['major',5,1]],[['mine',3,3],['banner',3,4],['runner',1,0]],{surveyorsChain:1});
  const ev=mv(s,'p0',3,3);assert.ok(!ev.fired.some(x=>x.rule==='surveyorsChain'));assert.equal(s.memo.player.surveyorsChain,undefined);
});
test('Cartridge: saved charges retain their window, and your turn may spend every ready charge (no cap of moves)',()=>{
  let s=hand([['runner',4,3],['runner',5,1],['seer',5,4],['banner',6,0]],[['warlord',3,3],['banner',0,0],['runner',2,1]],{emptyCartridge:3});
  mv(s,'p0',3,3);mv(s,'e2',2,2);s=JSON.parse(JSON.stringify(s));s.memo.player.emptyCartridge.charges.push({dead:'p0',ready:s.moves.player},{dead:'p0',ready:s.moves.player});
  const ready=s.memo.player.emptyCartridge.charges.filter(c=>c.ready===s.moves.player).length;
  assert.equal(ready,3);
  // The owner, 7 December 2026: your turn has no cap of moves, so each ready charge is a step; none is left after.
  for(let i=0;i<ready;i++){const target=E.ACTIONS.emptyCartridge.targets(E.viewFor(s,'player'),'player')[0];assert.ok(target,'a step for charge '+(i+1));assert.ok(E.useAction(s,'player','emptyCartridge',target));}
  assert.equal(s.movedThisTurn.player.length,ready);assert.equal(E.canAction(s,'player','emptyCartridge'),false);
});
test('The Sergeant’s Roll-Call Board: temporary attack bonus actually changes combat outcome and is consumed',()=>{
  const s=hand([['major',4,3,{combatMark:{secondMuster:2}}],['banner',6,0],['runner',5,1]],[['colonel',3,3],['banner',0,0],['runner',2,1]],{secondMuster:2});
  assert.equal(E.fightOpts(s,'p0','e0').attGrowth,2);
  assert.equal(mv(s,'p0',3,3).attack.result,'attacker');assert.equal(p(s,'p0').combatMark.secondMuster,0);
});
test('Psalter: a fresh reserve is not a resurrection, and healing is capped',()=>{
  const s=hand([['runner',4,3],['banner',6,0],['major',5,1]],[['warlord',3,3],['banner',0,0],['runner',2,1]],{tidePsalter:2,reserveBattalion:1});
  s.reserveRoster=[{unit:'reserve',type:'runner',quirks:[]}];mv(s,'p0',3,3);
  const fresh=s.pieces.find(q=>q.unit==='reserve');assert.ok(fresh?.alive);assert.ok(!fresh.combatMark?.psalterReturned);
  const r=setup(['tide_stained_psalter','tide_stained_psalter']);
  const g=hand([['runner',4,3,{combatMark:{psalterReturned:true},unit:r.army.find(x=>x.type==='runner').uid}],['banner',6,0],['major',5,5]],[['assassin',3,3,{revealed:true,seen:'start'}],['warlord',2,3,{revealed:true,seen:'start'}],['banner',0,0]],{tidePsalter:2});
  r.fight.game=g;r.sanity=r.maxSanity-2;g.sanity={n:r.sanity,max:r.maxSanity};const ev=R.playerMove(r,move(g,'p0',3,3));assert.equal(r.sanity,r.maxSanity);assert.equal(ev.fired.find(x=>x.rule==='tidePsalter').data.amount,2);
});
test('Chalk: first subsequent attack spends bonus; mark expires when unclaimed',()=>{
  const s=hand([['mine',4,3],['warlord',5,3],['banner',6,0]],[['sapper',3,3],['banner',0,0],['major',4,4]],{watchChalk:2},'enemy');
  mv(s,'e0',4,3);mv(s,'p1',4,3);assert.equal(E.fightOpts(s,'p1','e2').attGrowth,2);s.turn='player';mv(s,'p1',4,4);assert.equal(p(s,'p1').combatMark.watchChalk,0);
  const a=hand([['mine',4,3],['warlord',5,3],['banner',6,0],['runner',3,5]],[['sapper',3,3],['banner',0,0],['major',3,4]],{watchChalk:1},'enemy');
  mv(a,'e0',4,3);mv(a,'p1',5,2);assert.ok(a.memo.player.watchChalk?.length);
  mv(a,'e2',3,5);assert.ok(!a.memo.player.watchChalk?.length);
});
test('Clerk: unaffordable training cannot charge; passing does not award silver',()=>{
  const r=setup(['clerks_carbon']);r.screen='reward';r.pending={options:[],mixedReward:true};r.catalogOwed={clerk:1};R.chooseReward(r,null);
  assert.ok(r.pending.clerkTraining);r.silver=22;assert.ok(R.offerWhy(r,r.pending.options[0],0));assert.equal(R.chooseReward(r,0,0),null);assert.equal(r.silver,22);assert.ok(R.chooseReward(r,null));assert.equal(r.silver,22);
});
test('New relic sprites are registered in the native palette and distinct',()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),root={};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','js','art-icons.js'),'utf8'),root);
  const ids=['surveyors_chain','empty_cartridge_box','second_muster','clerks_carbon','tide_stained_psalter','broken_spring','watchmans_chalk','unposted_letter'];
  const silhouettes=new Set();
  for(const id of ids){const rec=C.RELICS[id]||C.TACTICS[id]||{icon:'r_'+id},s=root.FD.SpriteData[rec.icon];assert.ok(s,id);assert.equal(s.w,16);assert.equal(s.h,16);assert.equal(s.rows.length,16);assert.ok(s.rows.every(r=>r.length===16&&[...r].every(k=>k==='.'||s.pal[k])));assert.ok(s.rows.some(r=>/[^.]/.test(r)));silhouettes.add(s.rows.join(''));}
  assert.equal(silhouettes.size,8);
});

test('Passive intel relics cannot spend more than their effective per-fight memo allowance',()=>{
  const a=hand([['sapper',4,3],['banner',6,0],['major',5,1]],[['mine',3,3],['warlord',3,4],['banner',0,0]],{surveyorsChain:1});
  a.memo.player.surveyorsChain=1; const ae=mv(a,'p0',3,3); assert.ok(!ae.fired.some(x=>x.rule==='surveyorsChain')); assert.equal(a.memo.player.surveyorsChain,1);
  const b=hand([['warlord',4,3],['banner',6,0],['major',5,1]],[['seer',3,3,{withdraws:1,withdrawFrom:['withdraw']}],['captain',3,4],['banner',0,0]],{unpostedLetter:1},'enemy');
  b.memo.player.unpostedLetter=1; const be=mv(b,'e0',4,3); assert.ok(!be.fired.some(x=>x.rule==='unpostedLetter')); assert.equal(b.memo.player.unpostedLetter,1);
});

test('The Mourner’s Duplicate Leaf prints a temporary revealed copy on the attacker’s old square once per copy', () => {
  const s = hand([['warlord',4,3],['banner',6,0]], [['runner',3,3],['seer',2,3],['runner',0,6],['banner',0,0]], {counterfeitObituary:1});
  assert.ok(mv(s,'p0',3,3).fired.some(e=>e.rule==='counterfeitObituary'));
  const copy = E.pieceAt(s,4,3);
  assert.equal(copy.owner,'player');
  assert.equal(copy.type,'runner');
  assert.equal(copy.revealed,true);
  assert.equal(copy.unit,null);
  mv(s,'e2',0,5);
  mv(s,'p0',2,3);
  assert.equal(s.pieces.filter(x=>x.owner==='player'&&!x.unit).length,1);
});

test('The Binder’s Fourth Clasp automatically runs visibly away from a sapper who clears a trap', () => {
  const s = hand([['mine',3,3],['banner',5,3],['runner',6,0]], [['sapper',2,3],['banner',0,0]], {lullabyLegs:1},'enemy');
  assert.ok(mv(s,'e0',3,3).fired.some(e=>e.rule==='lullabyLegs'));
  const book = p(s,'p1');
  assert.equal(Math.abs(book.r-3)+Math.abs(book.c-3),3);
  assert.equal(book.revealed,true);
  assert.equal(s.memo.player.lullabyLegs,1);
});

test('Wrenhaven Countermarch takes the dead attacker’s square once and leaves turn ownership intact', () => {
  const s = hand([['captain',3,3,{quirks:['seatThief']}],['runner',6,0],['banner',6,6]], [['runner',2,3],['runner',1,3],['runner',0,6],['banner',0,0]], {},'enemy');
  assert.ok(mv(s,'e0',3,3).fired.some(e=>e.rule==='seatThief'));
  assert.equal(E.pieceAt(s,2,3).id,'p0');
  assert.equal(s.turn,'player');
  mv(s,'p1',6,1);
  mv(s,'e1',2,3);
  assert.equal(E.pieceAt(s,2,3).id,'p0');
  assert.equal(p(s,'p0').seatThefts,1);
});

test('Chalk Mark, the tactic: any horror’s attack on your trap marks the square it came from; the first of yours to enter it gets a tactical action', () => {
  // The trap holds: the colonel falls, and the square it attacked from is marked.
  const s = hand([['mine', 4, 3], ['major', 3, 2], ['banner', 6, 0]], [['colonel', 3, 3], ['banner', 0, 0], ['runner', 2, 3]], { watchChalk: 1, xf_watchChalk: 1, xf_grants: 1 }, 'enemy');
  const ev = mv(s, 'e0', 4, 3);
  assert.equal(ev.attack.result, 'defender');
  assert.deepEqual(s.memo.player.watchChalk, [{ r: 3, c: 3 }]);
  assert.ok(ev.fired.some(x => x.rule === 'watchChalk' && x.data.kind === 'mark'));
  s.turn = 'player';
  const ev2 = mv(s, 'p1', 3, 3);
  assert.ok(ev2.fired.some(x => x.rule === 'watchChalk' && x.data.kind === 'claimed'));
  assert.equal(s.extra.player && s.extra.player.src, 'watchChalk', 'a tactical action at once on your turn (an attack on the runner beside it)');
  assert.ok(!s.memo.player.watchChalk.length, 'claimed once');
  // A 3 clears the trap: the square it came from is marked, not the trap's.
  const t = hand([['mine', 4, 3], ['major', 3, 2], ['banner', 6, 0]], [['sapper', 3, 3], ['banner', 0, 0], ['runner', 1, 1]], { watchChalk: 1, xf_watchChalk: 1, xf_grants: 1 }, 'enemy');
  assert.equal(mv(t, 'e0', 4, 3).attack.result, 'attacker');
  assert.deepEqual(t.memo.player.watchChalk, [{ r: 3, c: 3 }]);
  // Under the classic rules, the cleared trap's square, as it was.
  const u = hand([['mine', 4, 3], ['major', 3, 2], ['banner', 6, 0]], [['colonel', 3, 3], ['banner', 0, 0], ['runner', 1, 1]], { watchChalk: 1 }, 'enemy');
  mv(u, 'e0', 4, 3);
  assert.ok(!u.memo.player || !(u.memo.player.watchChalk || []).length, 'the classic Chalk Mark waits for a cleared trap');
});
