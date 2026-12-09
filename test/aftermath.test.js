'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const Run=require('../js/run'), Engine=require('../js/engine');
test('fight ledger records real gains and losses, caps sanity, survives reload, and includes payout',()=>{
  let r=Run.newRun({seed:5,start:'kennel'});Run.enterNode(r,r.map.rows[0][0].id);
  const before={silver:r.silver,sanity:r.sanity};
  assert.equal(r.fight.resources.sanity.before,before.sanity);
  Run.sanity(r,-10);Run.sanity(r,3);Run.silver(r,12);Run.silver(r,-4);
  r=Run.sanitize(JSON.parse(JSON.stringify(r)));
  assert.equal(r.fight.resources.sanity.lost,10);assert.equal(r.fight.resources.sanity.gained,3);
  Run.beginFight(r);const g=r.fight.game;g.phase='over';g.winner='player';g.reason='banner';
  const s=Run.endFight(r);
  for(const k of ['silver','sanity']){const a=s.resources[k];assert.equal(a.before,before[k]);assert.equal(a.after,r[k]);assert.equal(a.gained-a.lost,a.after-a.before);}
  assert.ok(s.resources.silver.gained>=12+s.silver);assert.equal(s.resources.silver.lost,4);
});
test('legacy fight without ledger does not invent a starting resource balance',()=>{
  const r=Run.newRun({seed:5,start:'kennel'});Run.enterNode(r,r.map.rows[0][0].id);delete r.fight.resources;Run.beginFight(r);
  const g=r.fight.game;g.phase='over';g.winner='enemy';g.reason='banner';const s=Run.endFight(r);assert.equal(s.resources,undefined);
});
test('a won fight logs every change of silver and sanity, so the reckoning adds up to the purse',()=>{
  for(const start of ['grandarmy','kennel','order']){
    const r=Run.newRun({seed:11,start});Run.enterNode(r,r.map.rows[0][0].id);Run.beginFight(r);
    const g=r.fight.game;g.phase='over';g.winner='player';g.reason='banner';
    const s=Run.endFight(r);
    const silver=s.silverLog.reduce((n,e)=>n+e[1],0), sanity=s.sanityLog.reduce((n,e)=>n+e[3],0);
    assert.equal(silver,s.resources.silver.after-s.resources.silver.before,start+' silver');
    assert.equal(sanity,s.resources.sanity.after-s.resources.sanity.before,start+' sanity');
    assert.ok(s.silverLog.some(e=>e[0]==='win'&&e[1]>0),start+' the win is its own line');
    assert.equal(s.silverLog.filter(e=>e[0]!=null).reduce((n,e)=>n+e[1],0),silver,start+' every line named');
  }
});
test('after-battle screen is the reckoning, preserves navigation, and keeps AI presentation private',()=>{
  const ui=fs.readFileSync(path.join(__dirname,'..','js','ui.js'),'utf8'), css=fs.readFileSync(path.join(__dirname,'..','css','style.css'),'utf8');
  const result=ui.slice(ui.indexOf('function renderEndcard()'),ui.indexOf('/* What you know about a piece'));
  for(const token of ['af-resources','rk-rows','af-details','continue-fight','data-act="board"','Choose reward','View descent results','Victory restores morale']) assert.ok(result.includes(token),token);
  assert.ok(!result.includes('s.beliefs'));assert.ok(!result.includes('s.temper'));assert.ok(css.includes('.rk-sum.af-sanity'));assert.ok(css.includes('.rk-row.rk-neg'));
  assert.ok(!/linear-gradient/.test(css.slice(css.indexOf('/* The Reckoning'),css.indexOf('/* The Reckoning')+8000)),'no gradients on the card');
});

test('rendered reckoning names each line, counts in order, and covers legacy, quick fight and retreat',()=>{
  const uiSource=fs.readFileSync(path.join(__dirname,'..','js','ui.js'),'utf8');
  const start=uiSource.indexOf('function renderEndcard()'), end=uiSource.indexOf('/* What you know about a piece',start);
  const render=new Function('ui','run','endTitle','spr','unitSpr','esc','INFO','C','Run','abilityWord','badgeId',uiSource.slice(start,end)+';return renderEndcard();');
  const C=require('../js/content'), s={won:true,name:'The test hall',turns:7,wounded:[{type:'runner'}],fallen:[],quirks:[],fired:[],
    resources:{silver:{before:20,after:55,gained:35,lost:0},sanity:{before:35,after:22,gained:2,lost:15}},
    silverLog:[['win',30],['ambush',5]],sanityLog:[['toll','toll',-15,-15],['recovery','victory',2,2],['recovery','rollCall',3,0]]};
  const g={turnCount:7,winner:'player',pieces:[{owner:'player',unit:'u1',type:'runner',alive:false,kills:0},{owner:'player',unit:'u2',type:'captain',alive:true,kills:2}]}, h={lastFight:{game:g,name:s.name},showEnd:true,summary:s};
  const args=(r)=>render(h,r,()=>({title:s.won?'Victory':'Defeat',reason:'Test'}),()=>'<i></i>',()=>'<i></i>',String,Engine.INFO,C,Run,String,()=>'grandarmy');
  let html=args({mode:'run',screen:'reward',silver:55,sanity:22,maxSanity:40,relics:[]});
  for(const t of ['Victory','+30','Ambush','+5','The toll for the fallen','−15','Victory restores morale','+2','at your limit','+0','>55<','>22<','/ 40','was 20','Choose reward','stand again','rk-kills']) assert.ok(html.includes(t),t);
  assert.ok(html.indexOf('+30')<html.indexOf('Ambush')&&html.indexOf('toll')<html.indexOf('restores morale'),'lines in the order they were paid');
  assert.ok(!html.includes('rk-wait'),'counted when there is no count');
  // Half-way through the count: the lines not yet counted keep their place, the purse stands where the lines have taken it.
  h.reckon=null;const ui2=Object.assign({},h,{reckon:{n:2,done:false}});
  html=render(ui2,{mode:'run',screen:'reward',silver:55,sanity:22,maxSanity:40,relics:[]},()=>({title:'Victory',reason:'Test'}),()=>'<i></i>',()=>'<i></i>',String,Engine.INFO,C,Run,String,()=>'grandarmy');
  assert.equal((html.match(/rk-wait/g)||[]).length,3);assert.ok(html.includes('>55<'));assert.ok(html.includes('>35<'));assert.ok(html.includes('counting'));
  s.won=false;s.secondChance=true;html=args({mode:'run',screen:'map',silver:55,sanity:22,maxSanity:40,relics:[]});assert.ok(html.includes('Return to map'));assert.ok(html.includes('Witch Bottle'));
  delete s.resources;html=args({mode:'run',screen:'over',silver:55,sanity:22,maxSanity:40,relics:[]});assert.ok(html.includes('earlier balance unavailable'));assert.ok(html.includes('View descent results'));
  html=args({mode:'quick',screen:'fight'});assert.ok(!html.includes('af-resources'));assert.ok(html.includes('Next fight'));
});
