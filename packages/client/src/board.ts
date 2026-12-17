import { HAND_LIMIT, PLACES, ROLE_INFO, SIDES, SQUARE, SUPPLIES, SUPPLY_ICON, WALL_PLACE, sideOf, type Role } from '@storm/rules';
import type { Ctx } from './table.js';
import { $, ask, esc } from './ui.js';

export const AV_GAME = 'storm';

interface Hooks { get(): Ctx | null; act(a: object): void; render(): void; burst(text: string, delay?: number): void }
let H: Hooks;
let lastStorm = 0;
let shown = '';
let discard: number[] = [];
export function reset() { lastStorm = 0; shown = ''; discard = []; }

const PLACE_ICON = ['🗼', '⚓', '🎣', '🛶', '🏝️', '🐟', '🥖', '🏖️', '🔔', '🏫', '🪨', '🌾', '⛲'];
/** Grid row and column for each place: the ring runs round the edge of a 4 x 4 board. */
const POS: [number, number][] = [[1, 1], [1, 2], [1, 3], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [3, 1], [2, 1]];
const SIDE_COL = ['#f59e0b', '#a16207', '#dc2626', '#0d9488'];

const supplyChip = (k: number, n?: number) => `<span class="sp" style="--sc:${SIDE_COL[k]}" title="${SUPPLIES[k]}">${SUPPLY_ICON[k]}${n !== undefined ? `<b>${n}</b>` : ''}</span>`;
const roleChip = (r: Role) => `<span class="role" title="${esc(ROLE_INFO[r].text)}">${ROLE_INFO[r].icon} ${ROLE_INFO[r].name}</span>`;

function townHtml(c: Ctx) {
  const { v } = c;
  const mine = c.myTurn && v.phase.k === 'turn';
  const moves = new Set(mine ? v.you!.moves : []), bails = new Set(mine ? v.you!.bails : []);
  const hits = new Map<number, string>();
  for (const h of v.lastStorm?.hits ?? []) hits.set(h.place, h.kind);
  const pawns = (x: number) => v.players.map((p, i) => (p.at === x ? `<i class="pawn${v.cur === i ? ' cur' : ''}" style="--pc:${c.cols[i]}" title="${esc(c.nameOf(i))} (${ROLE_INFO[p.role].name})">${ROLE_INFO[p.role].icon}</i>` : '')).join('');
  const cells = POS.map(([r, col], x) => {
    const side = sideOf(x), w = v.water[x], wall = v.walls[side], anchor = WALL_PLACE[side] === x;
    const hit = hits.get(x);
    return `<button class="plc s${side}${wall ? ' walled' : ''}${moves.has(x) ? ' can' : ''}${bails.has(x) ? ' bail' : ''}${w >= 3 ? ' full' : ''}${hit ? ` hit-${hit}` : ''}" data-place="${x}" style="grid-area:${r}/${col};--sc:${SIDE_COL[side]}" aria-label="${esc(PLACES[x])}, water ${w} of 3${moves.has(x) ? ', you can move here' : ''}">
      <span class="water" style="--w:${w}"></span>
      <span class="pi">${PLACE_ICON[x]}</span><span class="pn">${esc(PLACES[x])}</span>
      <span class="drops">${[0, 1, 2].map(n => `<i class="${n < w ? 'on' : ''}"></i>`).join('')}</span>
      ${anchor ? `<span class="wallneed">${wall ? '🧱 Wall up' : `${SUPPLY_ICON[side]} wall here`}</span>` : ''}
      <span class="pawns">${pawns(x)}</span></button>`;
  }).join('');
  const pct = Math.round((v.damage / v.damageLimit) * 100);
  const sq = `<button class="sq${moves.has(SQUARE) ? ' can' : ''}" data-place="${SQUARE}" aria-label="Town Square">
    <span class="pi">${PLACE_ICON[SQUARE]}</span><span class="pn">Town Square</span><span class="pawns">${pawns(SQUARE)}</span>
    <span class="meters"><span class="dm"><b>Damage ${v.damage} / ${v.damageLimit}</b><span class="dbar"><i style="width:${pct}%"></i></span></span>
    <span class="row3"><span>🌧️ ${v.stormRate} a turn</span><span>🌊 ${v.waves} waves</span><span>📦 ${v.supplyLeft} left</span></span>
    <span class="wl">${SIDES.map((sd, i) => `<span class="${v.walls[i] ? 'up' : ''}" style="--sc:${SIDE_COL[i]}">${SUPPLY_ICON[i]} ${sd}</span>`).join('')}</span></span></button>`;
  return `<div class="town">${cells}${sq}</div>`;
}

function crewHtml(c: Ctx) {
  const { v } = c;
  return `<div class="crew">${v.players.map((p, i) => {
    const counts = [0, 1, 2, 3].map(k => p.hand.filter(x => x === k).length);
    return `<div class="cm${v.cur === i && v.phase.k !== 'over' ? ' on' : ''}${i === c.me ? ' me' : ''}" style="--pc:${c.cols[i]}">
      <div class="cmh"><b>${esc(c.nameOf(i))}</b>${roleChip(p.role)}</div>
      <div class="cmt">${esc(ROLE_INFO[p.role].text)}</div>
      <div class="cmh2"><span>${PLACE_ICON[p.at]} ${esc(PLACES[p.at])}</span><span class="hc">${counts.map((n, k) => (n ? supplyChip(k, n) : '')).join('') || '<span class="note">no supplies</span>'}</span><small>${p.hand.length}/${HAND_LIMIT}</small></div></div>`;
  }).join('')}</div>`;
}

export function renderBoard(c: Ctx) {
  const { v } = c;
  const host = $('#board');
  const wide = host.getBoundingClientRect().width > 760;
  host.innerHTML = `<div class="sh ${wide ? 'wide' : 'tall'}"><div class="left">${townHtml(c)}</div><div class="right">${crewHtml(c)}</div></div>`;

  const acts: string[] = [];
  if (c.myTurn && v.phase.k === 'turn' && v.you) {
    const y = v.you, me = v.players[y.seat];
    acts.push(`<span class="hint">${v.actionsLeft} action${v.actionsLeft === 1 ? '' : 's'} left · tap a glowing place to move</span>`);
    if (y.bails.includes(me.at)) acts.push('<button data-a="bail">🪣 Bail here</button>');
    if (y.build >= 0) acts.push(`<button class="go" data-a="build">🧱 Raise the ${SIDES[y.build]} wall</button>`);
    if (y.gives.length && me.hand.length) acts.push('<button data-a="give">🤝 Give</button>');
    acts.push('<button data-a="done">End turn</button>');
  }
  $('#acts').innerHTML = acts.join('');

  const pop = $('#pop');
  let html = '';
  if (v.phase.k === 'discard' && c.myTurn) {
    const me = v.players[c.me!];
    const left = (k: number) => me.hand.filter(x => x === k).length - discard.filter(x => x === k).length;
    html = `<div class="box"><b class="t">Too many supplies</b><p>You can carry ${HAND_LIMIT}. Tap ${v.phase.n} to put back.</p>
      <div class="disc">${[0, 1, 2, 3].filter(k => me.hand.includes(k)).map(k => `<button data-back="${k}" ${left(k) ? '' : 'disabled'}>${supplyChip(k, left(k))}<small>${SUPPLIES[k]}</small></button>`).join('')}</div>
      <p class="note">Putting back: ${discard.map(k => SUPPLIES[k]).join(', ') || 'nothing yet'}</p><div class="row2"><button data-dclear="1">Start over</button><button class="pri" data-dgo="1" ${discard.length === v.phase.n ? '' : 'disabled'}>Put back</button></div></div>`;
  } else discard = [];
  if (pop.dataset.html !== html) { pop.innerHTML = html; pop.dataset.html = html; }
  pop.hidden = !html;

  const ls = v.lastStorm;
  if (ls && ls.n !== lastStorm) {
    if (lastStorm && ls.wave) H.burst('BIG WAVE!');
    else if (lastStorm && ls.hits.some(h => h.kind === 'damage')) H.burst('THE TOWN IS HIT!');
    lastStorm = ls.n;
  }
  if (v.phase.k === 'over' && shown !== 'over') { shown = 'over'; H.burst(v.won ? 'HARBOR SAVED!' : 'THE STORM WON'); }
}

export function turnText(c: Ctx) {
  const { v, me } = c;
  if (v.phase.k === 'over') return v.won ? 'THE HARBOR IS SAFE' : 'THE STORM WON';
  if (me === null || v.cur !== me) return `${v.players[v.cur].name.toUpperCase()}'S TURN`;
  if (v.phase.k === 'discard') return 'PUT SUPPLIES BACK';
  return `YOUR TURN · ${v.actionsLeft} ACTION${v.actionsLeft === 1 ? '' : 'S'}`;
}

export function seatNote(c: Ctx, i: number) {
  const p = c.v.players[i];
  return `${ROLE_INFO[p.role].icon} ${ROLE_INFO[p.role].name} · ${PLACES[p.at]}`;
}

export function scoreHtml(c: Ctx) {
  const { v } = c;
  return `<span>Co-op · ${['Calm', 'Rough', 'Gale'][v.rules.storm]}</span><b>Walls ${v.walls.filter(Boolean).length} / 4</b><span>Damage ${v.damage} / ${v.damageLimit}</span>`;
}

export function resultTitle(c: Ctx) {
  return c.v.won ? 'The crew saved the harbor!' : 'The storm won this time';
}

export function resultCols(c: Ctx) {
  return { head: ['Helper', 'Walls'], cells: (seat: number) => { const p = c.v.players[seat]; return [`${ROLE_INFO[p.role].icon} ${ROLE_INFO[p.role].name}`, `${c.v.walls.filter(Boolean).length} / 4`]; } };
}

async function giveFlow(c: Ctx) {
  const y = c.v.you!, me = c.v.players[y.seat];
  let to = y.gives[0], kind = me.hand[0];
  const body = () => `<p class="note">${me.role === 'quartermaster' ? 'As Quartermaster you can hand a supply to anyone, anywhere.' : 'Hand a supply to a crewmate in the same place.'}</p>
    <div class="gpick"><b>To</b><div>${y.gives.map(i => `<button data-to="${i}" class="${i === to ? 'sel' : ''}" style="--pc:${c.cols[i]}">${esc(c.nameOf(i))}</button>`).join('')}</div></div>
    <div class="gpick"><b>Supply</b><div>${[...new Set(me.hand)].map(k => `<button data-kind="${k}" class="${k === kind ? 'sel' : ''}">${supplyChip(k)} ${SUPPLIES[k]}</button>`).join('')}</div></div>
    <div class="row"><button class="pri" data-v="go">Give</button><button data-v="x">Cancel</button></div>`;
  const r = await ask('Give a supply', `<div class="gbody">${body()}</div>`, box => box.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLElement>('[data-to]'), b = t.closest<HTMLElement>('[data-kind]');
    if (a) to = +a.dataset.to!; else if (b) kind = +b.dataset.kind!; else return;
    box.querySelector('.gbody')!.innerHTML = body();
  }));
  if (r === 'go') H.act({ t: 'give', to, kind });
}

export function initBoard(h: Hooks) {
  H = h;
  $('#board').addEventListener('click', e => {
    const c = H.get();
    if (!c?.myTurn || c.v.phase.k !== 'turn' || !c.v.you) return;
    const pl = (e.target as HTMLElement).closest<HTMLElement>('[data-place]');
    if (!pl) return;
    const x = +pl.dataset.place!, y = c.v.you;
    const mv = y.moves.includes(x), bl = y.bails.includes(x);
    if (mv && bl) void ask(PLACES[x], '<div class="row"><button class="pri" data-v="move">Move there</button><button data-v="bail">Bail it from here</button><button data-v="x">Cancel</button></div>').then(r => {
      if (r === 'move') H.act({ t: 'move', to: x }); else if (r === 'bail') H.act({ t: 'bail', at: x });
    });
    else if (mv) H.act({ t: 'move', to: x });
    else if (bl) H.act({ t: 'bail', at: x });
  });
  $('#acts').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    const c = H.get();
    if (!b || !c?.myTurn) return;
    const a = b.dataset.a!;
    if (a === 'bail') H.act({ t: 'bail' });
    else if (a === 'build' || a === 'done') H.act({ t: a });
    else if (a === 'give') void giveFlow(c);
  });
  $('#pop').addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const c = H.get();
    if (!c || c.v.phase.k !== 'discard') return;
    const b = t.closest<HTMLElement>('[data-back]');
    if (b) { if (discard.length < c.v.phase.n) discard.push(+b.dataset.back!); H.render(); }
    else if (t.closest('[data-dclear]')) { discard = []; H.render(); }
    else if (t.closest('[data-dgo]')) { H.act({ t: 'discard', kinds: discard }); discard = []; }
  });
}
