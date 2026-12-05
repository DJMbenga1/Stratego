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
test('after-battle screen separates resources, preserves navigation, and keeps AI presentation private',()=>{
  const ui=fs.readFileSync(path.join(__dirname,'..','js','ui.js'),'utf8'), css=fs.readFileSync(path.join(__dirname,'..','css','style.css'),'utf8');
  const result=ui.slice(ui.indexOf('function renderEndcard()'),ui.indexOf('/* What you know about a piece'));
  for(const token of ['af-resources','af-field','af-details','continue-fight','data-act="board"','Choose reward','View descent results']) assert.ok(result.includes(token),token);
  assert.ok(!result.includes('s.beliefs'));assert.ok(!result.includes('s.temper'));assert.ok(css.includes('.af-resource.af-sanity'));assert.ok(css.includes('.af-resource.af-negative'));
});

test('rendered aftermath distinguishes gain, loss, legacy, quick fight and retreat',()=>{
  const uiSource=fs.readFileSync(path.join(__dirname,'..','js','ui.js'),'utf8');
  const start=uiSource.indexOf('function renderEndcard()'), end=uiSource.indexOf('/* What you know about a piece',start);
  const render=new Function('ui','run','endTitle','spr','unitSpr','esc','INFO','C','Run','abilityWord',uiSource.slice(start,end)+';return renderEndcard();');
  const C=require('../js/content'), s={won:true,name:'The test hall',turns:7,wounded:[{type:'runner'}],fallen:[],quirks:[],resources:{silver:{before:20,after:55,gained:35,lost:0},sanity:{before:35,after:22,gained:2,lost:15}},fired:[]};
  const g={turnCount:7}, h={lastFight:{game:g,name:s.name},showEnd:true,summary:s};
  const args=(r)=>render(h,r,()=>({title:s.won?'Victory':'Defeat',reason:'Test'}),()=>'<i></i>',()=>'<i></i>',String,Engine.INFO,C,Run,String);
  let html=args({mode:'run',screen:'reward',silver:55,sanity:22,maxSanity:40,relics:[]});
  assert.ok(html.includes('af-silver'));assert.ok(html.includes('af-sanity af-negative'));assert.ok(html.includes('+35'));assert.ok(html.includes('−13'));assert.ok(html.includes('Now 22 / 40'));assert.ok(html.includes('Choose reward'));assert.ok(html.includes('Fallen soldiers return'));
  s.won=false;s.secondChance=true;html=args({mode:'run',screen:'map',silver:55,sanity:22,maxSanity:40});assert.ok(html.includes('Return to map'));assert.ok(html.includes('Witch Bottle'));
  delete s.resources;html=args({mode:'run',screen:'over',silver:55,sanity:22,maxSanity:40});assert.ok(html.includes('earlier balance unavailable'));assert.ok(html.includes('View descent results'));
  html=args({mode:'quick',screen:'fight'});assert.ok(!html.includes('af-resources'));assert.ok(html.includes('Next fight'));
});
