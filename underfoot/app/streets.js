// Builds whole lost neighbourhoods from the outlines in lostdata.js
export default function buildArea(THREE, kit, area) {
  const g = new THREE.Group(), { painted, roof, brick, dark } = kit, HOUSE = 4.8;
  // One house front: door, ground window and two upper windows. Repeats along every long wall.
  const front = painted(256, 384, c => {
    c.fillStyle = '#9c7f5c'; c.fillRect(0, 0, 256, 384);
    for (let y = 0; y < 384; y += 8) for (let x = (y / 8 % 2) * 12; x < 256; x += 24) { c.fillStyle = ['#a38763', '#94774f', '#8c7050', '#a88e6c'][(x * 7 + y * 3) % 4]; c.fillRect(x, y, 23, 7); }
    const win = (x, y, w, h) => { c.fillStyle = '#d9cfb6'; c.fillRect(x - 6, y - 10, w + 12, h + 18); c.fillStyle = '#2c343b'; c.fillRect(x, y, w, h); c.fillStyle = '#e8e0cc'; c.fillRect(x + w / 2 - 2, y, 4, h); c.fillRect(x, y + h / 2 - 2, w, 4); };
    win(36, 60, 54, 92); win(160, 60, 54, 92); win(36, 232, 66, 96);
    c.fillStyle = '#d9cfb6'; c.fillRect(150, 208, 78, 176); c.fillStyle = '#2f4034'; c.fillRect(160, 240, 58, 144); c.fillStyle = '#2c343b'; c.fillRect(160, 216, 58, 20);
    c.fillStyle = '#d9cfb6'; c.fillRect(0, 0, 256, 14); c.fillRect(0, 366, 150, 18);
  }, [1, 1]);
  const pos = { front: [], plain: [], roof: [] }, uv = [], chimneys = [];
  for (const [n, rings] of area.blocks.entries()) {
    const pts = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 10, r[i + 1] / 10)); return o; });
    const a = Math.abs(THREE.ShapeUtils.area(pts[0])), [cx, cz] = [pts[0][0].x, pts[0][0].y];
    let h = a < 90 ? 4 : 7 + ((cx * 3 + cz) % 10) / 8;
    const box = new THREE.Box2().setFromPoints(pts[0]);
    for (const [x, z, t] of area.tall) if (box.containsPoint(new THREE.Vector2(x, z)) && (box.max.x - box.min.x) * (box.max.y - box.min.y) < 6000) h = t;
    if (area.heights) h = area.heights[n];
    for (const r of pts) for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], L = p.distanceTo(q), long = L > 4 && a >= 90;
      (long ? pos.front : pos.plain).push(q.x, 0, q.y, p.x, 0, p.y, p.x, h, p.y, q.x, 0, q.y, p.x, h, p.y, q.x, h, q.y);
      if (long) { const n = Math.max(1, Math.round(L / HOUSE)); uv.push(0, 0, n, 0, n, 1, 0, 0, n, 1, 0, 1);
        if (L > 9) for (let k = 0; k <= n; k++) { const t = k / n; chimneys.push([p.x + (q.x - p.x) * t - (q.y - p.y) / L * 2.2, h, p.y + (q.y - p.y) * t + (q.x - p.x) / L * 2.2]); } }
    }
    const flat = pts.flat();
    for (const t of THREE.ShapeUtils.triangulateShape(pts[0], pts.slice(1))) { const [A, B, C] = t.map(i => flat[i]), up = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0;
      for (const v of up ? [A, B, C] : [A, C, B]) pos.roof.push(v.x, h, v.y); }
  }
  for (const [k, m] of [['front', front], ['plain', brick], ['roof', roof]]) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos[k], 3));
    if (k === 'front') geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (k === 'roof' && area.span) geo.setAttribute('uv', new THREE.Float32BufferAttribute(pos.roof.flatMap((v, i) => i % 3 === 0 ? [v / area.span] : i % 3 === 2 ? [1 - v / area.span] : []), 2)); // the old map lies over the roofs
    geo.computeVertexNormals(); const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  }
  const stacks = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, 2.2, .9), brick, chimneys.length), at = new THREE.Matrix4();
  chimneys.forEach(([x, y, z], i) => stacks.setMatrixAt(i, at.makeTranslation(x, y + .7, z))); g.add(stacks);

  if (area.gasholder) { const [x, z, r] = area.gasholder; // iron bell inside its guide frame
    kit.add(g, new THREE.CylinderGeometry(r - 1.5, r - 1.5, 13, 48), kit.iron, x, 6.5, z);
    for (let i = 0; i < 20; i++) { const t = i * Math.PI / 10; kit.box(g, .7, 22, .7, dark, x + Math.cos(t) * r, 0, z + Math.sin(t) * r); }
    for (const y of [11, 21.5]) { const ring = kit.add(g, new THREE.TorusGeometry(r, .3, 6, 60), dark, x, y, z); ring.rotation.x = Math.PI / 2; } }

  for (const s of area.streets) { // name boards hung above the street, readable from both ends
    const board = kit.sign(s.name.toUpperCase(), 1024, 160, '#f4ecd6', '#1f1a14', 104);
    for (let i = 1; i < s.line.length; i++) { const [a, b] = [s.line[i - 1], s.line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 55)), ry = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k < n; k++) { const t = (k + .5) / n; for (const turn of [0, Math.PI]) { const m = kit.add(g, new THREE.PlaneGeometry(6.4, 1), board, a[0] + (b[0] - a[0]) * t, 4.6, a[1] + (b[1] - a[1]) * t, ry + turn); m.castShadow = false; } } } }
  return g;
}