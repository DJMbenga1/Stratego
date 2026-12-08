/* UI directions prototype: the screens, built once from one set of components. Every direction dresses the
 * same markup, so differences between directions are the art direction alone; the floor changes only the
 * place (map, board, backdrop). Components: hud, panel, inset, card, btn (primary / s / p), tab, kbd, tag,
 * chip, pc (a piece on the board), plaque, meter. */
(function (root) {
  'use strict';
  const D = root.UID, S = root.FD.Sprites, FL = root.UIFLOOR;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const im = (name, cls = '') => `<img class="${cls}" src="${S.url(name) || ''}" alt="">`;
  const kbd = k => k ? `<kbd>${k}</kbd>` : '';
  const btn = (label, key, cls = '', icon) => `<button class="btn ${cls}">${icon ? im(icon, 'bi') : ''}<span>${label}</span>${kbd(key)}</button>`;
  const tag = ([t, tone]) => `<span class="tag ${tone || ''}">${t}</span>`;
  const rankTxt = r => typeof r === 'number' ? r : r === 'Trap' ? 'T' : r === 'Book' ? 'B' : r;

  function hud(n, place) {
    const h = D.hud, pct = Math.round(h.sanity / h.sanityMax * 100);
    return `<header class="hud">
      <div class="crest"><b class="disp">Floor <span class="numr">${ROMAN[n - 1]}</span></b><span class="lab">${FL.F[n].name}</span></div>
      <div class="stat san" title="Sanity">${im('i_sanity', 'ico')}<span class="tube"><i style="width:${pct}%"></i></span><span class="num">${h.sanity}<small>/${h.sanityMax}</small></span></div>
      <div class="stat sil" title="Silver">${im('i_silver', 'ico')}<span class="num">${h.silver}</span></div>
      <div class="relics">${h.relics.map(r => `<span class="rel">${im(r)}</span>`).join('')}</div>
      <nav class="tabs">${place === 'Army' ? `<button class="tab">Map${kbd('Esc')}</button><span class="tab on">Army</span>` : `<span class="tab on">${place}</span><button class="tab">Army${kbd('P')}</button>`}</nav>
      <div class="sys">${btn('Rules', 'H', 's sm')}${btn('Menu', 'M', 's sm')}</div>
    </header>`;
  }

  function armyPanel(side, compact) {
    const yours = side === 'you', list = yours ? D.yours : D.theirs;
    const sub = yours ? '11 standing · 1 seen · 0 fallen' : '10 standing · 1 found · 1 fallen';
    const rows = list.map(u => {
      const chips = [];
      for (let i = 0; i < u.n; i++) {
        const st = yours ? '' : i < (u.fell || 0) ? 'fell' : i < (u.fell || 0) + (u.found || 0) ? 'found' : 'unk';
        chips.push(`<span class="chip ${yours ? 'you' : 'foe'} ${st}">${im(u.spr)}</span>`);
      }
      return `<li class="rk"><span class="rn">${typeof u.rank === 'number' ? u.rank : `<small>${u.rank}</small>`}</span><span class="nm">${u.name}</span><span class="chips">${chips.join('')}</span></li>`;
    }).join('');
    return `<section class="panel army ${side}${compact ? ' compact' : ''}">
      <header class="ph"><h2 class="sec">${yours ? 'Yours' : 'Theirs'}</h2><span class="lab">${sub}</span></header>
      <ol class="ranks">${rows}</ol></section>`;
  }

  function boardHtml(n) {
    const B = D.board, f = FL.F[n], N = B.size;
    const tiles = { 1: [4, 3], 2: [3, 3], 3: [3, 3], 4: [3, 3], 5: [2, 2], 6: [3, 2] }[n];
    const blocked = (r, c) => B.lakes.some(([a, b]) => a === r && b === c) || (!f.eye && B.eye[0] === r && B.eye[1] === c);
    const cells = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const k = (r * 7 + c * 3 + (r * c) % 5);
      const t = blocked(r, c) ? `t_f${n}_block_${k % tiles[1]}` : `t_f${n}_floor_${k % tiles[0]}`;
      const coord = (r === N - 1 ? `<i class="cf">${'abcdefg'[c]}</i>` : '') + (c === 0 ? `<i class="cr">${N - r}</i>` : '');
      cells.push(`<div class="cell${blocked(r, c) ? ' blk' : ''}" style="grid-area:${r + 1}/${c + 1};background-image:url(${S.url(t)})">${coord}</div>`);
    }
    if (f.eye) cells.push(`<div class="eye" style="grid-area:${B.eye[0] + 1}/${B.eye[1] + 1}">${im('x_eye')}</div>`);
    for (const [r, c] of B.moves) cells.push(`<i class="mv" style="grid-area:${r + 1}/${c + 1}"></i>`);
    for (const p of B.pieces) {
      const pos = `grid-area:${p.r + 1}/${p.c + 1}`;
      if (p.side === 'you') cells.push(`<div class="pc you${p.sel ? ' sel' : ''}${p.seen ? ' seen' : ''}" style="${pos}"><i class="shd"></i><i class="base"></i>${im(p.spr, 'fig')}${p.rank !== '' ? `<b class="rk">${p.rank}</b>` : ''}${p.seen ? '<b class="eyed"></b>' : ''}</div>`);
      else if (p.open) cells.push(`<div class="pc foe open" style="${pos}"><i class="shd"></i><i class="base"></i>${im(p.open, 'fig')}<b class="rk">${p.rank}</b></div>`);
      else cells.push(`<div class="pc foe hid${p.target ? ' tgt' : ''}" style="${pos}"><i class="shd"></i><i class="base"></i>${im('e_hidden', 'fig')}${p.mark ? `<b class="mk">${p.mark}</b>` : ''}${p.target ? '<b class="odds">Attack</b>' : ''}</div>`);
    }
    return `<div class="mount"><div class="housing"><div class="board">${cells.join('')}</div></div></div>`;
  }

  function fight(n) {
    const F = D.fight;
    return `${hud(n, 'Fight')}
    <div class="body fight">
      <aside class="rail l">${armyPanel('you')}</aside>
      <main class="stage">
        <div class="bhead">
          <div class="bh1"><h1 class="fname disp">${F.name}</h1>
          <div class="plaque you"><span>Your turn</span></div>
          <div class="slots"><span class="slot used">Maneuver</span><span class="slot">Tactical</span></div>
          <span class="lab turnno">Turn ${F.turn}</span></div>
          <p class="log"><span class="lab">Last</span> ${F.log}</p>
        </div>
        ${boardHtml(n)}
        <div class="bfoot">
          <div class="acts">${btn('Forward!', 'Q', 'p', 'act_forward')}${btn('Steel', 'E', 'p', 'act_steel')}${btn('Fight rules', 'T', 's')}</div>
          ${btn('End turn', 'F')}
        </div>
      </main>
      <aside class="rail r">${armyPanel('foe')}</aside>
    </div>`;
  }

  function mapStage(n) {
    const map = D.map, pos = FL.layout(map), f = FL.F[n];
    const nodes = map.rows.flat().map(node => {
      const [x, y] = pos[node.id], boss = node.k === 'boss';
      const st = node.here ? 'here' : node.done ? 'done' : node.open ? 'open' : 'lock';
      const icon = boss ? floorMaster(n).spr : map.icons[node.k];
      const name = boss ? floorMaster(n).name : map.names[node.k];
      return `<div class="node ${st}${boss ? ' boss' : ''}" style="left:${x * 2}px;top:${y * 2}px">${im(icon, 'ni')}<span class="nl">${name}</span></div>`;
    }).join('');
    return `<div class="mount mapmount"><div class="mapwrap" style="background-image:url(${FL.mapUrl(n, map)})">
      <div class="cartouche"><b class="disp">Floor ${ROMAN[n - 1]}: ${f.name}</b><span class="lab">${f.map}</span></div>${nodes}</div></div>`;
  }
  const MASTERS = { 1: ['The Tall Curator', 'b_curator'], 2: ['The Restorer', 'b_restorer'], 3: ['The Follower', 'b_follower'], 4: ['The Mourner', 'b_mourner'], 5: ['The Climber', 'b_climber'], 6: ['The Sleeper', 'b_sleeper'] };
  const floorMaster = n => ({ name: MASTERS[n][0], spr: MASTERS[n][1] });

  function floorPanel(n) {
    const M = D.master, f = FL.F[n], fm = floorMaster(n);
    return `<section class="panel floorcard">
      <header class="ph"><h2 class="sec">The master</h2><span class="lab">Wakes when half its horrors are gone</span></header>
      <div class="master"><span class="portrait">${im(fm.spr)}</span><div><b class="mname">${fm.name}</b><p class="lore">${n === 3 ? M.lore : 'It waits at the foot of the floor. You will learn its ways when it wakes.'}</p></div></div>
      <h3 class="lab hd">Its rules</h3>
      <ul class="rules">${M.rules.map(([a, b]) => `<li>${tag([a, 'foe'])}<span>${b}</span></li>`).join('')}</ul>
      <h3 class="lab hd">This floor</h3>
      <ul class="rules">${(n === 3 ? M.floor : [['Close quarters', 'Blocked squares fill the middle of every board.']]).map(([a, b]) => `<li>${tag([a])}<span>${b}</span></li>`).join('')}</ul>
      <p class="intro">${f.idea}</p>
    </section>`;
  }

  function map(n) {
    return `${hud(n, 'Map')}
    <div class="body map">
      <aside class="rail l">${armyPanel('you', true)}</aside>
      <main class="stage">${mapStage(n)}</main>
      <aside class="rail r">${floorPanel(n)}</aside>
    </div>`;
  }

  function card(o, extra = '') {
    const kindIcon = { piece: 'i_teach', upgrade: 'i_star', relic: 'i_find', provision: 'i_provisions', mutation: 'i_heart' }[o.lane] || 'i_star';
    const body = o.picks
      ? `<ul class="picks">${o.picks.map(([who, what, k]) => `<li>${btn(`${who} · <b>${what}</b>`, k, 's pick')}</li>`).join('')}</ul>`
      : `${o.tags ? `<div class="ctags">${o.tags.map(tag).join('')}</div>` : ''}<p class="clore">${o.lore}</p>`;
    return `<article class="card k-${o.lane} r-${o.rar} ${extra}">
      <header class="ch"><span class="ck">${im(kindIcon, 'kic')}${o.kind}</span><span class="cr">${o.rar}</span></header>
      <div class="cb">
        <div class="ctop"><span class="cart">${im(o.spr)}</span><h3 class="ct">${o.title}${o.rank ? ` <span class="crank">${o.rank}</span>` : ''}</h3></div>
        <p class="crules">${o.rules}</p>
        ${body}
      </div>
      ${o.act ? `<footer class="cf">${btn(o.act, o.key)}</footer>` : ''}
    </article>`;
  }

  // An offer: the kind and its rarity in the head, the thing itself in a lit window, what it does, then
  // the one way to take it (or, for an upgrade, one row for each soldier it can teach). Every row shows its key.
  const PIPS = { common: 1, uncommon: 2, rare: 3, legendary: 4 };
  function offer(o, lit = false) {
    const art = `<span class="${o.lane === 'piece' ? 'ofig' : 'oobj'}">${im(o.spr)}</span>`;
    const rules = o.rank ? o.rules.replace(/^Rank \d+\.\s*/, '') : o.rules;   // the rank is on its own plate
    const body = o.picks
      ? `<ul class="picks">${o.picks.map(([who, what, k]) => { const u = D.yours.find(y => y.name === who); return `<li><button class="pick">${u ? `<span class="chip">${im(u.spr)}</span>` : ''}<span class="pw"><small>${who}</small><b>${what}</b></span>${kbd(k)}</button></li>`; }).join('')}</ul>`
      : (o.tags ? `<div class="ctags">${o.tags.map(tag).join('')}</div>` : '');
    return `<article class="card offer k-${o.lane} r-${o.rar}${lit ? ' lit' : ''}">
      <header class="ch"><span class="ck">${o.kind}</span><span class="cr"><span class="pips">${'<i></i>'.repeat(PIPS[o.rar] || 1)}</span>${o.rar}</span></header>
      <div class="oart">${art}</div>
      <div class="cb"><h3 class="ct">${o.title}</h3>${o.rank ? `<span class="crank">Rank ${o.rank}</span>` : ''}<p class="crules">${rules}</p>${body}</div>
      ${o.act ? `<footer class="cf">${btn(o.act, o.key, lit ? '' : 's')}</footer>` : ''}
    </article>`;
  }

  function spoils(n) {
    return `${hud(n, 'Spoils')}
    <div class="body room">
      <aside class="rail l">${armyPanel('you', true)}</aside>
      <main class="stage">
        <header class="shead"><h1 class="disp big">Spoils</h1><p class="sub">The Flooded Aisle is yours. Choose one.</p><span class="lab">11 in the expedition · 11 of 13 places filled</span></header>
        <div class="offers">${D.offers.map((o, i) => offer(o, i === 0)).join('')}</div>
        <footer class="sfoot">${btn('Pass', 'X', 's')}${btn('Dismiss a piece', 'D', 's')}</footer>
      </main>
    </div>`;
  }

  function army(n) {
    const P = D.party;
    const cards = D.yours.map(u => `<article class="card k-piece r-common pcard">
      <header class="ch"><span class="ck">${typeof u.rank === 'number' ? 'Rank ' + u.rank : u.rank}</span><span class="cr">×${u.n}</span></header>
      <div class="cb"><div class="ctop"><span class="cart">${im(u.spr)}</span><h3 class="ct">${u.name}</h3></div>
      <p class="crules">${u.rules}</p><div class="ctags">${u.tags.map(tag).join('')}</div><p class="clore">${u.lore}</p></div></article>`).join('');
    return `${hud(n, 'Army')}
    <div class="body armyv">
      <main class="stage">
        <section class="panel phead">
          <div class="figs">${['pp_grandarmy_runner', 'pp_grandarmy_warlord', 'pp_grandarmy_assassin'].map(s => `<span class="pfig"><i class="base"></i>${im(s)}</span>`).join('')}</div>
          <div class="pname"><h1 class="disp big">${P.name}</h1><span class="lab">11 owned · 11 of 13 fielded · 3 abilities · 4 relics</span></div>
          <dl class="doc">${[['Doctrine', P.doctrine], ['Signature', P.signature], ['Track', P.track]].map(([k, [a, b]]) => `<div><dt class="lab">${k}</dt><dd><b>${a}.</b> ${b}</dd></div>`).join('')}</dl>
        </section>
        <h2 class="sec rule"><span>Your pieces, by rank</span></h2>
        <div class="pgrid">${cards}</div>
        <h2 class="sec rule"><span>Your relics</span></h2>
        <div class="rgrid">${D.relics.map(r => `<article class="card k-relic r-${r.rar} rcard"><div class="cb"><div class="ctop"><span class="cart">${im(r.spr)}</span><div><h3 class="ct">${r.name}</h3><p class="crules">${r.rules}</p></div></div></div></article>`).join('')}</div>
      </main>
    </div>`;
  }

  function title(n) {
    const figs = ['pp_grandarmy_runner', 'pp_order_warlord', 'pp_grandarmy_warlord', 'pp_asylum_seer', 'pp_grandarmy_assassin'];
    return `<div class="body title">
      <div class="tscene"><span class="thid">${im('e_hidden')}</span>${figs.map((s, i) => `<span class="tfig f${i}"><i class="base"></i>${im(s)}</span>`).join('')}</div>
      <h1 class="logo disp">None of Us<br>May Wake</h1>
      <p class="tag-line">Stratego against hidden horrors, six floors deep. Lose a fight and the descent is over.</p>
      <div class="menu">${btn('Resume the descent', 'C')}${btn('Begin a new descent', 'N', 's')}${btn('Quick skirmish', 'Q', 's')}${btn('How to play', 'H', 's')}${btn('Settings', 'M', 's')}</div>
      <p class="lab meta">Descents: 14 · Deepest: Floor V · Came back up: 2</p>
    </div>`;
  }

  function rules(n) {
    return `${map(n)}
    <div class="modal-back"></div>
    <div class="modal card k-rules">
      <header class="mh"><h1 class="disp big">How to play</h1><nav class="tabs"><span class="tab on">Rules</span><button class="tab">Tips${kbd('T')}</button><button class="tab">Fight rules</button></nav>${btn('Close', 'Esc', 's sm')}</header>
      <div class="mb">
        <p class="lead">A game of hidden ranks, like Stratego. Both sides set their pieces face down. You know what the horrors brought, never where each one stands.</p>
        ${D.tips.map(([h, t]) => `<h2 class="sec">${h}</h2><p>${t}</p>`).join('')}
        <h2 class="sec">The ranks</h2>
        <table class="rt"><tbody>${D.yours.slice(0, 6).map(u => `<tr><td class="rn">${rankTxt(u.rank)}</td><td>${im(u.spr, 'rti')}</td><td><b>${u.name}</b></td><td>${u.rules}</td></tr>`).join('')}</tbody></table>
      </div>
    </div>`;
  }

  function kit(n) {
    const tileUrl = S.url(`t_f${n}_floor_0`);
    const tok = (cls, spr, inner = '') => `<div class="tokcell" style="background-image:url(${tileUrl})"><div class="pc ${cls}"><i class="shd"></i><i class="base"></i>${im(spr, 'fig')}${inner}</div></div>`;
    return `${hud(n, 'Kit')}
    <div class="body kitv">
      <main class="stage">
        <section class="panel kp"><header class="ph"><h2 class="sec">Buttons</h2><span class="lab">primary · secondary · a power</span></header>
          <div class="row">${btn('End turn', 'F')}${btn('Fight rules', 'T', 's')}${btn('Steel', 'E', 'p', 'act_steel')}${btn('Pass', 'X', 's')}</div>
          <div class="row">${btn('Buy', '', '', 'i_silver')}<button class="btn" disabled><span>Need 15 more</span></button>${btn('Rules', 'H', 's sm')}</div>
          <h3 class="lab hd">Tabs and keys</h3>
          <div class="row"><nav class="tabs"><span class="tab on">Map</span><button class="tab">Army${kbd('P')}</button></nav> <kbd>Q</kbd><kbd>Esc</kbd><kbd>F</kbd></div>
          <h3 class="lab hd">Meters</h3>
          <div class="row"><div class="stat san">${im('i_sanity', 'ico')}<span class="tube"><i style="width:62%"></i></span><span class="num">25<small>/40</small></span></div><div class="stat sil">${im('i_silver', 'ico')}<span class="num">64</span></div></div>
        </section>
        <section class="panel kp"><header class="ph"><h2 class="sec">Words</h2><span class="lab">three levels of heading, one body</span></header>
          <h1 class="disp big">Display heading</h1><h2 class="sec">Section heading</h2><span class="lab">A LABEL · 11 STANDING</span>
          <p>Body text: what a piece does, said once and plainly. <b>Rules first</b>, lore second.</p>
          <div class="row">${tag(['Formation'])}${tag(['Field Scout', 'you'])}${tag(['Withdrawal', 'foe'])}${tag(['Vulnerable', 'bad'])}</div>
        </section>
        <section class="panel kp"><header class="ph"><h2 class="sec">The board's tokens</h2><span class="lab">yours · found · hidden · chosen</span></header>
          <div class="row toks">${tok('you', 'pp_grandarmy_major', '<b class="rk">4</b>')}${tok('foe open', 'e_runner', '<b class="rk">2</b>')}${tok('foe hid', 'e_hidden', '<b class="mk">≤4</b>')}${tok('you sel', 'pp_grandarmy_warlord', '<b class="rk">7</b>')}</div>
          <h3 class="lab hd">Plaques</h3>
          <div class="row"><div class="plaque you"><span>Your turn</span></div><div class="plaque foe"><span>The horrors' turn</span></div></div>
        </section>
        <section class="kcards">${offer(D.offers[0], true)}${offer(D.offers[2])}</section>
        <section class="panel kp"><header class="ph"><h2 class="sec">A list</h2><span class="lab">the army column</span></header><ol class="ranks inset">${armyPanel('foe').match(/<li[\s\S]*?<\/li>/g).slice(3, 6).join('')}</ol></section>
      </main>
    </div>`;
  }

  const SCREENS = { fight, map, spoils, army, title, rules, kit };
  function render(el, dir, floor, screen) {
    el.className = 'dv';
    el.dataset.dir = dir; el.dataset.floor = floor; el.dataset.screen = screen;
    let dust = '';
    for (let i = 0; i < 22; i++) dust += `<i style="left:${(i * 37 + 11) % 100}%;top:${(i * 53 + 7) % 100}%;--d:${(i % 7) * .6}s;--t:${5 + (i % 5)}s"></i>`;
    el.innerHTML = `<div class="bk"></div><div class="dust">${dust}</div>${SCREENS[screen](floor)}`;
    fitBoard(el);
  }

  // The board is as large as the stage allows: whatever is left between the
  // state above it and the actions below, in whole logical pixels a cell.
  function fitBoard(el) {
    const st = el.querySelector('.body.fight .stage'); if (!st || !st.isConnected) return;
    const b = st.querySelector('.board'), m = st.querySelector('.mount');
    b.style.setProperty('--bs', '140px');
    const cs = getComputedStyle(st), px = k => parseFloat(cs[k]) || 0;
    const head = st.querySelector('.bhead').offsetHeight, foot = st.querySelector('.bfoot').offsetHeight;
    const v = st.clientHeight - px('paddingTop') - px('paddingBottom') - head - foot - 2 * px('rowGap') - (m.offsetHeight - b.offsetHeight) - 6;
    const h = st.clientWidth - px('paddingLeft') - px('paddingRight') - (m.offsetWidth - b.offsetWidth) - 6;
    b.style.setProperty('--bs', Math.max(140, Math.floor(Math.min(v, h) / 14) * 14) + 'px');
  }
  root.UISCREENS = { render, fitBoard, SCREENS, names: { fight: 'Fight', map: 'Map', spoils: 'Spoils', army: 'Army', title: 'Title', rules: 'How to play', kit: 'The kit' } };
})(typeof self !== 'undefined' ? self : this);
