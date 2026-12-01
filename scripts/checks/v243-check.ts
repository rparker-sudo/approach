// 2.4.3 logic checks (coachTools243): board fit, rack moves and undo.
import { fitRackGrid, fitRings, fitStations, ringChrome, RING_GAP, RING_PAD } from '../../src/lib/boardFit';
import { FLAGS } from '../../src/lib/flags';
let f = 0; const ok = (c: boolean, m: string) => { console.log(c ? 'pass' : 'FAIL', m); if (!c) f++; };

ok(FLAGS.coachTools243 === true, 'flag coachTools243 is on');

// Rings: every rack fits in the body at common projector/laptop sizes, for 1–12 racks.
const screens = [[1872, 820], [1318, 540], [976, 560], [1232, 600]];
let ringsFit = true; const bad: string[] = [];
for (const [w, h] of screens) for (let n = 1; n <= 12; n++) {
  const { size, cols } = fitRings(n, w, h);
  const rows = Math.ceil(n / cols);
  const cardW = size + RING_PAD * 2 + 2;
  const cardH = size + ringChrome(size);
  const totalW = cols * cardW + (cols - 1) * RING_GAP;
  const totalH = rows * cardH + (rows - 1) * RING_GAP;
  if (totalW > w + 0.5 || totalH > h + 0.5) { ringsFit = false; bad.push(`${w}x${h} n=${n} ${totalW}x${totalH}`); }
}
ok(ringsFit, `rings: all racks fit (1–12 racks, 4 screen sizes)${bad.length ? ' ' + bad.join(', ') : ''}`);
ok(fitRings(3, 1872, 820).size > fitRings(9, 1872, 820).size, 'rings: fewer racks get bigger rings');
ok(fitRings(6, 1872, 820).size >= 260, `rings: 6 racks at 1920×1080 stay readable (${fitRings(6, 1872, 820).size}px)`);

// Stations: all cards fit.
let stOk = true;
for (const [w, h] of screens) for (let n = 2; n <= 8; n++) {
  const r = fitStations(n, 4, w, h, 72);
  const cols = Math.max(1, Math.floor((w + 16) / (r.cardW + 16)));
  const rows = Math.ceil(n / cols);
  if (rows * r.cardH + (rows - 1) * 16 > h + 0.5) stOk = false;
}
ok(stOk, 'stations: all station cards fit (2–8 stations, 4 screen sizes)');

// Live view by rack: 6 racks of 3 and 9 racks of 3 fit on one page at 1920×1080.
const g6 = fitRackGrid([3, 3, 3, 3, 3, 3], 1872, 820);
const g9 = fitRackGrid([3, 3, 3, 3, 3, 3, 3, 3, 2], 1872, 820);
ok(!!g6 && !!g9, 'live by rack: 6 and 9 racks fit without paging at 1920×1080');
if (g6) ok(Math.ceil(6 / g6.cols) * g6.cellH + (Math.ceil(6 / g6.cols) - 1) * 20 <= 820, 'live by rack: cells fit the height');
ok(fitRackGrid(Array(30).fill(4), 900, 400) === null, 'live by rack: a room too big for the smallest tile pages (null)');

if (f) process.exitCode = 1;
