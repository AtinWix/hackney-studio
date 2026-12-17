// Lost Hackney cinemas, modelled from archive photographs and drawings. Local axes: x along the front (viewer's right),
// z towards the viewer. Sites were placed on the 1890s map and present-day addresses; sizes are scaled from the pictures.
export default function cinemas(THREE, { add, box, sign, stone, dark, brick, glass, cream, roof, iron }) {
  const text = (g, s, w, h, x, y, z, bg = '#e9dfc8', fg = '#2a211a', ry = 0) => { const m = add(g, new THREE.PlaneGeometry(w, h), sign(s, 1024, Math.round(1024 * h / w), bg, fg), x, y, z, ry); m.castShadow = false; return m; };
  const arch = (g, w, h, m, x, y, z, d = .12) => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.closePath(); return add(g, new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), m, x, y, z); };
  const block = (g, pts, h, m) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), o = add(g, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }), m, 0, 0, 0); o.rotation.x = -Math.PI / 2; return o; };
  const turned = (ry, f) => site => { const g = new THREE.Group(); g.rotation.y = ry; site.add(g); f(g); };
  const doors = (g, w, n, x, z = .05) => { box(g, w, 2.9, .1, dark, x, 0, z); for (let i = 0; i < n; i++) box(g, w / n - .25, 2.5, .06, glass, x - w / 2 + w / n * (i + .5), .1, z + .07); };
  const fins = (g, xs, y, h, d = .5) => xs.forEach(x => box(g, .35, h, d, cream, x, y, d / 2));

  return [
    { name: 'Regal Cinema (later ABC)', dates: '1936 to 1998', at: [-0.0557392, 51.5397837], back: 30, from: -2.3, build: turned(-2.54, g => {
      block(g, [[-7.4, -.3], [7.4, -.3], [23, -5.5], [39, -13], [30, -30], [-7.4, -30]], 11, brick);
      for (const y of [4.2, 9.8]) { const a = box(g, 33.5, .3, .3, cream, 23.2, y, -6.6); a.rotation.y = .38; }
      box(g, 15, 11.6, 1, cream, 0, 0, -.5); box(g, 11, .5, 1, cream, 0, 11.6, -.5); box(g, 6.6, 1, 1, cream, 0, 11.6, -.5); box(g, 7, 2.5, 7, brick, 3, 11, -9);
      fins(g, [-2.7, -.9, .9, 2.7], 4.4, 8, .4);
      for (const x of [-1.8, 0, 1.8]) { box(g, 1.1, 2.5, .1, glass, x, 4.6, .03); box(g, 1.1, 1.9, .1, glass, x, 8.2, .03); }
      for (const x of [-5.6, 5.6]) for (const y of [4.4, 8.6]) { const p = add(g, new THREE.CylinderGeometry(.38, .38, .12, 20), glass, x, y, .03); p.rotation.x = Math.PI / 2; }
      text(g, 'REGAL', 4.6, 1.3, 5, 6.4, .12, '#8c2b20', '#f4ecd6'); text(g, 'NOW|SHOWING', 4.6, 1.3, -5, 6.4, .12);
      doors(g, 9, 6, 0); box(g, 10.5, .7, 2.6, cream, 0, 3.3, 1.2); text(g, 'REGAL  HACKNEY', 10.2, .6, 0, 3.65, 2.52);
    }) },
    { name: 'Empress Cinema (later Essoldo)', dates: '1912, rebuilt 1933, gone 1990s', at: [-0.0550471, 51.5417604], back: 26, from: -1.3, build: turned(-1.57, g => {
      box(g, 15, 11.5, 34, brick, 0, 0, -17.6); box(g, 15, 12.6, .9, cream, 0, 0, -.45); box(g, 2.8, 12, 3, cream, 8.6, 0, -2);
      for (let y = .8; y < 10; y += .55) box(g, 15.02, .04, .03, stone, 0, y, .01);
      text(g, 'E  M  P  R  E  S  S', 13.6, 1.5, 0, 11.2, .06);
      for (const x of [-1.95, 0, 1.95]) { box(g, 1.25, 5.6, .1, dark, x, 4.6, .04); box(g, .95, 5.2, .1, glass, x, 4.8, .08); }
      fins(g, [-2.95, -1, 1, 2.95], 3.6, 9.6); for (const y of [12.6, 13.1]) box(g, 13.5, .08, .08, iron, 0, y, -.1);
      box(g, 1.7, 1.4, .1, glass, -5.5, .9, .04); for (const y of [1.2, 3.8, 7, 10]) box(g, .7, 1.1, .1, glass, 8.6, y, -.48);
      doors(g, 6.4, 5, 0); box(g, 8.6, .5, 2.8, cream, 0, 3.1, 1.3);
    }) },
    { name: 'Hackney Pavilion', dates: '1914 to 1970s', at: [-0.0551007, 51.545542], back: 42, from: -1.45, build: turned(-1.668, g => {
      box(g, 24, 9.6, 16, cream, -5.5, 0, -8); box(g, 24.4, .4, .7, cream, -5.5, 9.4, .1); box(g, 11, 13, 10, cream, 12, 0, -11.2);
      for (let i = 0; i < 8; i++) { const x = -16 + i * 3; arch(g, 2.1, 3.3, stone, x, .2, 0); arch(g, 1.6, 2.9, i % 2 ? glass : brick, x, .2, .05); arch(g, 2.2, 3.1, stone, x, 5.4, 0); arch(g, 1.8, 2.8, cream, x, 5.5, .05); }
      box(g, 24.4, .35, .8, stone, -5.5, 4.1, .2); box(g, 24.2, .15, .4, stone, -5.5, 5.2, .25); for (let x = -17.2; x < 6.2; x += .5) box(g, .16, .75, .16, stone, x, 4.45, .25);
      text(g, 'HACKNEY  PAVILION', 13, .8, -5.5, 8.95, .16);
      const s = new THREE.Shape(); s.moveTo(-5.5, 0); s.lineTo(-5.5, 13); s.lineTo(5.5, 13); s.lineTo(5.5, 0); s.lineTo(4.1, 0); s.lineTo(4.1, 4.6); s.absarc(0, 4.6, 4.1, 0, Math.PI, false); s.lineTo(-4.1, 0); s.closePath();
      add(g, new THREE.ExtrudeGeometry(s, { depth: .6, bevelEnabled: false, curveSegments: 28 }), cream, 12, 0, 0);
      for (const x of [6.8, 17.2]) box(g, .6, 13, 6.2, cream, x, 0, -3.1); box(g, 11, .4, 6.4, cream, 12, 12.6, -3.1);
      const inner = new THREE.MeshLambertMaterial({ color: 0xa08a5f, side: THREE.BackSide }); // coffered half-dome over the entrance
      add(g, new THREE.SphereGeometry(4.3, 28, 14, Math.PI, Math.PI, 0, Math.PI / 2), inner, 12, 4.6, 0).rotation.y = Math.PI;
      for (let i = 1; i < 8; i++) { const t = i * Math.PI / 8, rib = add(g, new THREE.TorusGeometry(4.2, .07, 5, 20, Math.PI / 2), stone, 12, 4.6, 0); rib.rotation.y = Math.PI - t + Math.PI; }
      box(g, 8.6, .9, 2, dark, 12, 3.7, -4); text(g, 'PAVILION', 7.6, .8, 12, 4.15, -2.98, '#3a2c20', '#f1ead8'); doors(g, 7.6, 5, 12, -4.4);
      for (let i = 0; i < 4; i++) box(g, 8, .16 * (4 - i), .4, stone, 12, 0, -2.4 + i * .4);
      for (const x of [8.7, 12, 15.3]) for (const d of [-.95, 0, .95]) box(g, .75, 1.6, .1, glass, x + d, 10.4, .6);
      box(g, 11.6, .45, 1.1, cream, 12, 13, .1);
    }) },
    { name: 'Hackney and Electric Picture Palaces', dates: '1909 to 1917', at: [-0.0553368, 51.546832], back: 24, from: 1.25, build: turned(1.367, g => {
      // Hackney Picture Palace, no. 331: twin Gothic gables over a white arcade front
      box(g, 10.6, 12.3, 18, brick, 0, 0, -9);
      for (const x of [-2.65, 2.65]) { const s = new THREE.Shape(); s.moveTo(-2.65, 0); s.lineTo(2.65, 0); s.lineTo(0, 4.6); add(g, new THREE.ExtrudeGeometry(s, { depth: 14, bevelEnabled: false }), brick, x, 12.3, -14);
        for (const k of [-1, 1]) { const r = box(g, 5.4, .22, .5, stone, x + k * 1.33, 14.5, .05); r.rotation.z = -k * 1.048; } box(g, .18, 1.4, .18, dark, x, 16.9, 0); add(g, new THREE.SphereGeometry(.24, 10, 8), dark, x, 18.3, 0);
        arch(g, 2.6, 3, stone, x, 11.9, 0); arch(g, 2.2, 2.7, glass, x, 12, .06); box(g, .9, .9, .1, stone, x, 15.2, .03); for (let i = -1.5; i < 2; i++) arch(g, .6, 1.9, glass, x + i * .78, 8.5, .02); }
      text(g, 'HACKNEY PICTURE PALACE', 6.4, .75, 0, 5.25, .62); box(g, 10.6, 1, .6, cream, 0, 4.7, .3);
      for (const x of [-4.3, 4.3]) { box(g, 2, 4.8, .6, cream, x, 0, .3); arch(g, 2.2, 1.6, cream, x, 5.1, 0, .6); text(g, 'CHERI-BIBI', 1.5, 1.1, x, 2.4, .62, '#f4ecd6', '#8c2b20'); }
      doors(g, 6.4, 4, 0); text(g, 'CHERI-BIBI', 4.6, 1, -2.6, 11.2, .1, '#f4ecd6', '#1f1a14'); text(g, 'ALL THE LATEST|PICTURES', 5, 1.9, 0, 7.4, .14, '#e9dfc8', '#8c2b20');
      // Electric Picture Palace, no. 329: a converted shop covered in painted boards
      const e = new THREE.Group(); e.position.x = -9.3; g.add(e); box(e, 7.7, 11.3, 12, brick, 0, 0, -6); box(e, 1.4, 4, .9, brick, -2.6, 11.3, -2);
      for (const y of [5.3, 8.3]) for (const x of [-2.5, 0, 2.5]) box(e, 1.3, 1.9, .1, glass, x, y, .02);
      text(e, 'ELECTRIC PICTURE PALACE', 7.5, .75, 0, 4.5, .1); text(e, 'ANIMATED PICTURE', 7.5, .75, 0, 7.75, .1); text(e, 'WE ARE ACKNOWLEDGED', 7.5, .75, 0, 10.8, .1);
      text(e, 'INTERESTING, AMUSING & INSTRUCTIVE', 7.5, .5, 0, 3.8, .1, '#3a2c20', '#f1ead8'); doors(e, 6.4, 3, 0);
    }) },
    { name: 'Odeon, Hackney Road', dates: '1938, now gone', at: [-0.0711913, 51.5311077], back: 34, from: -.3, build: turned(.122, g => {
      box(g, 18, 14, 36, brick, 0, 0, -18.6); box(g, 18.1, 11.4, 1, cream, 0, 3.4, -.4); box(g, 18.2, 3.4, 1.2, dark, 0, 0, -.5); box(g, .3, 11.4, 9, cream, -9.1, 3.4, -5);
      for (let y = 4.8; y < 14.5; y += 1.25) box(g, 18.14, .07, .06, stone, 0, y, .11);
      box(g, 21, .45, 14, dark, -.6, 15, -5.5); box(g, 18, .5, 12, cream, 0, 14.6, -6);
      box(g, 1.1, 13.2, 1.6, cream, 4, 3.4, .5); arch(g, 1.1, 1.2, cream, 4, 16.4, -.3, 1.6); [...'ODEON'].forEach((c, i) => text(g, c, .95, 1.2, 4, 14.8 - i * 1.5, 1.33, '#e9dfc8', '#a3261c'));
      for (let i = 0; i < 4; i++) box(g, 1.9, 1, .1, glass, -6.2 + i * 2.2, 5, .12);
      doors(g, 9, 6, -2.5, .12); box(g, 13.5, .9, 3, dark, -1.5, 3.3, 1.5); text(g, 'ODEON', 5, .75, -.5, 3.75, 3.03, '#2b2521', '#f1ead8');
      box(g, 11, 9, 14, brick, 14.6, 0, -7.2); box(g, 11, 3, .3, dark, 14.6, 0, 0); text(g, 'NEXT|WEEK', 3.4, 4.2, 14.4, 6, -.1);
    }) },
    { name: 'Odeon, Dalston', dates: '1939 to 1960s', at: [-0.0763974, 51.5449068], back: 32, from: 1.85, build: turned(1.418, g => {
      box(g, 18, 9.6, 30, brick, -4, 0, -15.6); box(g, 18, 10, 1, cream, -4, 0, -.4); box(g, 7.6, 15, 7.6, cream, 8.6, 0, -3.5); box(g, 8.3, .3, 8.3, cream, 8.6, 15, -3.5); box(g, 5.5, 10.5, 22, brick, 7.6, 0, -18);
      box(g, 18.1, 3, .2, dark, -4, 0, .1); box(g, 7.8, 3, 7.8, dark, 8.6, 0, -3.5);
      const tile = y => { box(g, 18.02, .04, .03, stone, -4, y, .11); box(g, 7.64, .04, 7.64, stone, 8.6, y, -3.5); }; for (let y = 3.6; y < 10; y += .8) tile(y); for (let y = 10; y < 15; y += .8) box(g, 7.64, .04, 7.64, stone, 8.6, y, -3.5);
      [...'ODEON'].forEach((c, i) => text(g, c, 1.2, 1.35, -7 + i * 1.6, 8.5, .14, '#e4d9bd', '#a3261c'));
      for (let i = 0; i < 6; i++) box(g, .95, .95, .1, glass, -11.4 + i * 2.5, 6.4, .12); for (const x of [-11.4, -9, -6.8, 3.4]) box(g, 1.8, 1.4, .1, glass, x, 4, .12);
      text(g, 'CAPTAIN|FROM CASTILE', 6, 2.5, -1.6, 5, .3); doors(g, 13, 7, -5, .22); box(g, 17, .5, 3, cream, -4.6, 3, 1.5);
      box(g, 4.6, 4.8, .12, dark, 9, 9.6, .33); for (let y = 9.9; y < 14.2; y += 1.15) box(g, 4.4, .12, .3, stone, 9, y, .4); box(g, .14, 5.6, .3, iron, 6.2, 9.2, .5);
      for (const y of [4, 6.6, 9.2]) box(g, .1, 1.2, .8, glass, 12.45, y, -2);
    }) },
    { name: 'South Hackney Picture House', dates: '1913 to 1941, demolished 1950s', at: [-0.0489878, 51.5418446], back: 26, from: 1.75, build: turned(1.5, g => {
      const s = new THREE.Shape([[-8.75, 0], [8.75, 0], [8.75, 7.1], [6.3, 8.5], [6.3, 9.2], [-6.3, 9.2], [-6.3, 8.5], [-8.75, 7.1]].map(p => new THREE.Vector2(...p)));
      add(g, new THREE.ExtrudeGeometry(s, { depth: .6, bevelEnabled: false }), brick, 0, 0, -.6); box(g, 17, 6.6, 28, brick, 0, 0, -14.6);
      const r = new THREE.Shape([[-8.5, 6.6], [8.5, 6.6], [0, 11.6]].map(p => new THREE.Vector2(...p))); add(g, new THREE.ExtrudeGeometry(r, { depth: 28, bevelEnabled: false }), roof, 0, 0, -28.6);
      box(g, 13, .5, 1, cream, 0, 9.1, -.25); box(g, 12.8, .25, .8, cream, 0, 8.5, -.2); box(g, 17.8, .75, .5, cream, 0, 4.7, .1); box(g, 17.6, .35, .3, cream, 0, 0, .1);
      text(g, 'THE SOUTH', 12, .95, 0, 7.75, .08, '#efe8d4', '#1d1915'); text(g, 'HOME PICTURES', 12, .95, 0, 6.8, .08, '#efe8d4', '#1d1915');
      text(g, 'EVENINGS 6 TO 11   MATINEES', 11.6, .5, 2.6, 5.07, .37, '#e9dfc8', '#8c2b20');
      box(g, 4.8, 4.3, .12, dark, -5.7, .1, .02); text(g, 'CINEMA', 4.4, .6, -5.7, 4.15, .12, '#1f2a24', '#e9dfc8');
      for (const x of [-8.4, -2.9, 8.4]) box(g, .6, 4.7, .25, cream, x, 0, .1);
      box(g, 4.8, 2.7, .1, cream, .6, 1.6, .04); text(g, 'VITAGRAPH', 4.3, 2.2, .6, 2.95, .12, '#51372a', '#e9dfc8');
      box(g, 2.2, 3.9, .12, cream, 4.85, 0, .04); box(g, 1.6, 3.4, .12, dark, 4.85, 0, .08); box(g, 1.9, 2.7, .12, cream, 7.2, 1.2, .04); box(g, 1.4, 2.1, .12, glass, 7.2, 1.5, .08);
      box(g, .14, 7.6, .14, dark, 0, 9.4, -.5); box(g, 2.2, 1.2, .05, brick, 1.2, 15.6, -.5);
      const flags = new THREE.MeshLambertMaterial({ color: 0xd9cba6, side: THREE.DoubleSide });
      for (const k of [-1, 1]) for (let i = 1; i < 12; i++) { const t = i / 12, f = new THREE.Shape([[-.2, 0], [.2, 0], [0, -.55]].map(p => new THREE.Vector2(...p))); add(g, new THREE.ShapeGeometry(f), flags, k * 6.2 * t, 13.4 - 3.8 * t - .7 * Math.sin(Math.PI * t), -.3); }
    }) },
    { name: 'Coliseum, Stoke Newington Road', dates: '1913 to 1972', at: [-0.0751974, 51.55172], back: 24, from: 1.7, build: turned(1.51, g => {
      const s = new THREE.Shape(); s.moveTo(-6.9, 0); s.lineTo(6.9, 0); s.lineTo(6.9, 8.9); s.quadraticCurveTo(5, 7.7, 2.6, 8.5); s.lineTo(2.6, 9.4); s.quadraticCurveTo(1.9, 9.2, 1.9, 10.6); s.lineTo(-1.9, 10.6); s.quadraticCurveTo(-1.9, 9.2, -2.6, 9.4); s.lineTo(-2.6, 8.5); s.quadraticCurveTo(-5, 7.7, -6.9, 8.9); s.closePath();
      add(g, new THREE.ExtrudeGeometry(s, { depth: .7, bevelEnabled: false }), cream, 0, 0, -.7); box(g, 13.6, 7.6, 30, brick, 0, 0, -15.7);
      const p = new THREE.Shape([[-2.3, 10.6], [2.3, 10.6], [0, 12.9]].map(q => new THREE.Vector2(...q))); add(g, new THREE.ExtrudeGeometry(p, { depth: .9, bevelEnabled: false }), stone, 0, 0, -.75);
      const q = new THREE.Shape([[-1.7, 10.8], [1.7, 10.8], [0, 12.45]].map(v => new THREE.Vector2(...v))); add(g, new THREE.ExtrudeGeometry(q, { depth: .08, bevelEnabled: false }), cream, 0, 0, .15);
      for (const x of [-2.75, 2.75, -6.7, 6.7]) box(g, .4, 8.4, .35, cream, x, 0, .1);
      for (const x of [-4.75, 4.75]) { box(g, 2.5, .25, .4, stone, x, 7, .1); box(g, 2.2, 2.9, .12, stone, x, 4, .02); box(g, 1.8, 2.5, .12, dark, x, 4.2, .07); for (const d of [-.42, .42]) for (const y of [4.3, 5.5]) box(g, .7, 1.05, .1, glass, x + d, y, .12);
        box(g, 3.3, .7, .12, dark, x, 2.7, .05); text(g, 'TO-DAY', 1.3, .8, x, 1.7, .05, '#e9dfc8', '#8c2b20'); }
      box(g, 5, 4.2, .15, stone, 0, 3.9, .08); text(g, 'ATTILA|THE|HUN', 1.7, 2.9, -1.15, 6, .2, '#efe8d4', '#8c2b20'); text(g, 'SON|OF THE|RED|PIRATE', 1.7, 2.9, 1.15, 6, .2, '#efe8d4', '#8c2b20');
      text(g, 'COLISEUM', 4, .75, 0, 9, .04); text(g, 'COLISEUM', 4.6, .5, 0, 3.6, .2); doors(g, 5, 4, 0);
      for (const x of [-8.5, 8.5]) { box(g, 3.1, 3.7, 4, cream, x, 0, -2); box(g, 1.5, 2.6, .12, dark, x, 0, .02); }
    }) },
    { name: 'Regent, Stamford Hill (later Odeon)', dates: '1929 to 1984', at: [-0.0730401, 51.5734049], back: 44, from: 2.5, build: turned(2.38, g => {
      box(g, 34, 14.6, 42, brick, 0, 0, -21.3); box(g, 17, 16.6, 2, brick, 0, 0, -.6); box(g, 34.6, .8, 1.2, cream, 0, 13, -.2); box(g, 34.4, .3, .9, cream, 0, 14.5, -.1); box(g, 17.6, .5, 2.6, cream, 0, 16.4, -.5);
      const s = new THREE.Shape([[-17, 14.6], [17, 14.6], [0, 19.6]].map(p => new THREE.Vector2(...p))); add(g, new THREE.ExtrudeGeometry(s, { depth: 40, bevelEnabled: false }), roof, 0, 0, -41.5);
      text(g, 'THE REGENT', 12, 1.5, 0, 15.4, .45);
      for (const x of [-6.2, 6.2]) { arch(g, 2.1, 5.2, stone, x, 7.6, .4); arch(g, 1.6, 4.8, glass, x, 7.7, .48); }
      for (const x of [-2, 0, 2]) { box(g, 1.8, 5, .12, stone, x, 7.8, .42); box(g, 1.45, 4.6, .12, glass, x, 8, .48); } for (const x of [-8.3, -4.2, 4.2, 8.3]) box(g, .7, 13, .4, stone, x, 0, .5);
      for (const x of [-12.8, 12.8]) box(g, 5, 4.5, .1, stone, x, 7.6, .02); // plain panels where the photograph shows relief work
      box(g, 18, 3, 5, cream, 0, 6.6, 2.6); box(g, 18.6, .4, 5.6, stone, 0, 9.5, 2.6); for (const x of [-8.4, 8.4]) { box(g, 1.3, 6.6, 4.6, cream, x, 0, 2.6); add(g, new THREE.SphereGeometry(.55, 12, 8), stone, x, 10.4, 4.2); }
      text(g, 'THE REGENT', 11, 1.6, 0, 8.1, 5.14); box(g, 19, 1.2, 3, dark, 0, 5.4, 6); text(g, 'TWO SECONDS     EDWARD G. ROBINSON', 18, .8, 0, 6, 7.53, '#1f1a16', '#f1ead8');
      doors(g, 15.4, 8, 0, 1.2); for (let i = 0; i < 4; i++) box(g, 15.2, .15 * (4 - i), .45, stone, 0, 0, 2 + i * .45);
      for (const k of [-1, 1]) { const x = k * 16.3; box(g, 13.6, 6.4, 5, brick, x, 0, 1.5); box(g, 13.8, .4, 5.4, cream, x, 6.2, 1.5); box(g, 13.6, 1, .2, dark, x, 4.6, 4.05); for (const d of [-4.4, 0, 4.4]) box(g, 3.7, 3.2, .12, glass, x + d, .9, 4.02); }
    }) },
    { name: 'Stamford Hill Cinema (Super Cinema)', dates: '1925 to 1960s', at: [-0.0710004, 51.573083], back: 27, from: -.3, build: turned(-.445, g => {
      box(g, 20.4, 7.6, 40, brick, 0, 0, -20.6); box(g, 12.4, 9.4, 1.6, cream, 0, 0, -.5); box(g, 13.2, .45, 2.4, cream, 0, 9.4, -.4);
      box(g, 11, 1.7, 8, cream, 0, 9.8, -6); box(g, 8, .6, 7, cream, 0, 11.5, -6); box(g, .9, 1, .9, stone, 0, 12.1, -3.5);
      const s = new THREE.Shape([[-6.6, 9.85], [6.6, 9.85], [0, 11.3]].map(p => new THREE.Vector2(...p))); add(g, new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false }), stone, 0, 0, -.8);
      for (const x of [-5.6, 5.6]) box(g, .9, 4.6, .3, stone, x, 4.8, .35);
      box(g, 7.4, 3.9, .15, dark, 0, 5.2, .32); text(g, 'WHY SAILORS|GO WRONG', 6.7, 3.2, 0, 7.15, .42, '#efe8d4', '#8c2b20');
      box(g, 20.8, 1, 1.2, cream, 0, 3.75, .5); text(g, 'STAMFORD  .  HILL  CINEMA', 8.6, .6, 0, 4.25, 1.12);
      doors(g, 11, 5, 0, .35); for (const x of [-5.8, -3.5, -1.2, 1.2, 3.5, 5.8]) add(g, new THREE.CylinderGeometry(.24, .29, 3.75, 16), cream, x, 1.87, .8);
      for (const x of [-8.3, 8.3]) { box(g, 4, 7.8, .9, cream, x, 0, -.3); box(g, 4.2, .3, 1.2, stone, x, 7.7, -.2); box(g, 2.5, 2.3, .12, dark, x, 4.95, .18); box(g, 3.6, 2.9, .12, glass, x, .6, .18); }
      text(g, 'THE GAY|DEFENDER', 2.1, 1.9, -8.3, 6.1, .27, '#51372a', '#e9dfc8'); text(g, 'TO-DAY', 2.1, 1.9, 8.3, 6.1, .27, '#e9dfc8', '#8c2b20'); text(g, 'SAUNDERS & Co', 3.5, .55, 8.3, 3.3, .3, '#efe8d4', '#1d1915');
      const a = box(g, 3.9, .1, 2, stone, -8.3, 3.2, 1.2); a.rotation.x = .5;
    }) },
  ];
}