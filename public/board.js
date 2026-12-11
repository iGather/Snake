/* Board generator: where the ladders and snakes go.
 *
 * Works both in the browser (exposes window.Board) and in Node (module.exports), so `npm test`
 * can check the board without a browser. The layout is fixed by a seed, so every game
 * uses the same board and best times can be compared.
 *
 * Every ladder has a snake on the very next square. Ladder feet are spread 5 to 8 squares apart,
 * and every ladder top and snake tail has its own square.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Board = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const COLS = 10, ROWS = 50, END = COLS * ROWS - 1;

  // Hand-placed dilemmas as [foot, top, snake tail]. A ladder skips every ladder between its
  // foot and its top, so look ahead before you press.
  const DILEMMAS=[
    [[52,63,40],[58,84,44]],                     // short ladder skips a much bigger one: wait
    [[186,202,172],[192,214,178],[204,226,190]], // small ladder lands just before a big one: take it now
    [[262,276,246],[268,288,252]],               // bigger one is only a little better: wait
    [[346,358,330],[354,384,338]],               // huge ladder just ahead: wait
    [[418,443,402],[428,446,406]],               // close call: take it now
  ];

  function build() {
    const ladders = {}, snakes = {};
    let seed=7;const rand=n=>(seed=seed*48271%2147483647)%n;
    const wins=DILEMMAS.map(c=>[c[0][0]-4,Math.max(...c.map(l=>l[1]))+3]);
    const inWin=(v,m=0)=>wins.some(([lo,hi])=>v>=lo-m&&v<=hi+m);
    const before=v=>wins.find(([lo,hi])=>v>=lo&&v<=hi)[0]-1; // keeps filler ladders from landing inside a dilemma
    // Ladder feet are spread evenly, 5 to 8 squares apart, so there are no clumps and no blank patches.
    const feet=[];
    for(let i=4;i<END-7;i+=5+rand(4)){if(i%COLS===COLS-1)i++;feet.push(i)}
    const used=new Set(feet.flatMap(i=>[i,i+1]));
    const free=(i,dir)=>{while(used.has(i))i+=dir;return i};
    const pairs=feet.map(i=>[i,free(Math.min(i+13+rand(18),END-1),-1),free(Math.max(i-14-rand(18),0),i<30?1:-1)]);
    const fixed=new Set(DILEMMAS.flat().map(l=>l[0])),filler=new Set();
    // [first blocked foot, last blocked foot, highest top] for each dilemma
    const areas=DILEMMAS.map(c=>[c[0][0]-4,Math.max(...c.map(l=>l[0]))+4,Math.max(...c.map(l=>l[1]))]);
    const blocked=f=>areas.some(([lo,hi])=>f>=lo&&f<=hi);
    const interior=f=>areas.some(([,hi,top])=>f>hi&&f<=top);
    for(let [f,t,l] of pairs){
      if(blocked(f))continue;
      const small=interior(f); // a small ladder (+5 to +8) in a stretch the dilemma ladders jump over
      if(small)t=f+5+rand(4);else if(inWin(t))t=before(t);
      if(t-f<5)continue;
      ladders[f]=t;snakes[f+1]=l;if(small)filler.add(f);
    }
    for(const c of DILEMMAS)for(const [f,t,l] of c){ladders[f]=t;snakes[f+1]=l}
    // fill any remaining stretch of more than 12 squares with another pair
    for(let again=true,guard=0;again&&guard<6;guard++){
      again=false;const f=Object.keys(ladders).map(Number).sort((a,b)=>a-b);
      for(let k=1;k<f.length;k++){
        if(f[k]-f[k-1]<=12)continue;
        let m=f[k-1]+Math.round((f[k]-f[k-1])/2);if(m%COLS===COLS-1)m++;
        if(blocked(m)||m in ladders||m+1 in ladders||m in snakes||m+1 in snakes)continue;
        const small=interior(m);
        ladders[m]=small?m+5+rand(4):m+13+rand(18);snakes[m+1]=Math.max(m-14-rand(18),0);if(small)filler.add(m);again=true;
      }
    }
    // drop any filler pair standing on a dilemma's landing square
    const landing=new Set(DILEMMAS.flat().flatMap(l=>[l[1],l[2]]));
    for(const f of Object.keys(ladders).map(Number)){
      if(fixed.has(f)||!(landing.has(f)||landing.has(f+1)))continue;
      const t=ladders[f],l=snakes[f+1];delete ladders[f];delete snakes[f+1];
      for(const nf of [f+1,f-1,f+2,f-2]){
        if(nf%COLS===COLS-1||blocked(nf)||landing.has(nf)||landing.has(nf+1)||nf in ladders||nf+1 in ladders||nf in snakes||nf+1 in snakes)continue;
        ladders[nf]=Math.max(t,nf+5);snakes[nf+1]=Math.min(l,nf-1);if(filler.has(f)){filler.delete(f);filler.add(nf)}break;
      }
    }
    // Every ladder top and snake tail gets its own square, never on a trigger and never right next to another end
    const T=new Set([...Object.keys(ladders),...Object.keys(snakes)].map(Number)),ends=new Set();
    for(const c of DILEMMAS)for(const [,t,l] of c){ends.add(t);ends.add(l)}
    const pick=(c,lo,hi,noWin,loose)=>{
      for(let d=0;d<=80;d++)for(const v of d?[c+d,c-d]:[c]){
        if(v<lo||v>hi||T.has(v)||ends.has(v)||(noWin&&inWin(v))||(!loose&&(ends.has(v-1)||ends.has(v+1))))continue;
        return v;
      }
    };
    const place=(c,lo,hi,noWin)=>{const v=pick(c,lo,hi,noWin)??pick(c,lo,hi,noWin,true)??pick(c,lo,hi,false,true);ends.add(v);return v};
    for(const f of Object.keys(ladders).map(Number).sort((a,b)=>a-b)){
      if(fixed.has(f))continue;
      ladders[f]=place(ladders[f],f+4,END-1,!filler.has(f));
      snakes[f+1]=place(snakes[f+1],0,f-1,false);
    }
    return { ladders, snakes };
  }

  // Parse a hand-written board file (see public/board.txt) into { ladders, snakes, version }.
  // Squares in the file are the numbers shown in the game (1..END+1); internally they are 0-based.
  // Throws an Error with a readable message on a malformed line or a square used twice.
  function parse(text) {
    const ladders = {}, snakes = {};
    let version = 1;
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    const lines = String(text).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim();
      if (!raw || raw.startsWith('#')) continue;
      const at = `line ${i + 1} ("${raw}")`;
      const vm = /^version\s*:\s*(\d+)$/i.exec(raw);
      if (vm) { version = Number(vm[1]); continue; }
      const m = /^([LS])\s+(\d+)\s+(\d+)$/i.exec(raw);
      if (!m) throw new Error(`${at}: expected "L <from> <to>", "S <from> <to>" or "version: N"`);
      const kind = m[1].toUpperCase();
      const from = Number(m[2]) - 1, to = Number(m[3]) - 1;
      if (has(ladders, from) || has(snakes, from)) throw new Error(`${at}: square ${from + 1} is used as a jump start more than once`);
      (kind === 'L' ? ladders : snakes)[from] = to;
    }
    return { ladders, snakes, version };
  }

  // Check a parsed layout against the rules the game relies on. Returns { errors, warnings }.
  function validate({ ladders, snakes, version }) {
    const errors = [], warnings = [];
    const N = END + 1; // squares are shown as 1..N
    const starts = new Set(), lands = new Map();
    const jump = (from, to, kind) => {
      const name = kind === 'L' ? 'ladder' : 'snake';
      if (from < 0 || from >= N) errors.push(`${name} starts off the board at ${from + 1}`);
      if (to < 0 || to >= N) errors.push(`${name} at ${from + 1} ends off the board at ${to + 1}`);
      if (kind === 'L' && to <= from) errors.push(`ladder ${from + 1} -> ${to + 1} must go up`);
      if (kind === 'S' && to >= from) errors.push(`snake ${from + 1} -> ${to + 1} must go down`);
      if (kind === 'L' && to === END) errors.push(`ladder ${from + 1} -> ${to + 1} lands straight on the finish`);
      starts.add(from);
      if (lands.has(to)) errors.push(`square ${to + 1} is the end of both ${lands.get(to)} and ${name} ${from + 1} -> ${to + 1}`);
      else lands.set(to, `${name} ${from + 1} -> ${to + 1}`);
    };
    for (const [from, to] of Object.entries(ladders)) jump(Number(from), to, 'L');
    for (const [from, to] of Object.entries(snakes)) jump(Number(from), to, 'S');
    for (const s of starts) if (lands.has(s)) errors.push(`square ${s + 1} is both a jump start and a jump end`);
    if (Object.keys(ladders).length < 1) errors.push('there are no ladders');
    else if (Object.keys(ladders).length < 10) warnings.push(`only ${Object.keys(ladders).length} ladders - the game may be very slow`);
    if (!Number.isInteger(version) || version < 1) errors.push('version must be a whole number of 1 or more');
    return { errors, warnings };
  }

  return { COLS, ROWS, END, DILEMMAS, build, parse, validate };
});
