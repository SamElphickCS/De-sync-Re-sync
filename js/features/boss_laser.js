// Visuals for the boss's homing core laser (logic lives in features/boss.js).
// A charge-up orb grows on the mech's reactor core while a targeting line locks onto the ring, then a layered
// beam fires: white-hot core, magenta body, two counter-scrolling energy spirals, a wide soft glow, pulse rings
// racing down the beam, and at the impact a glowing pool, expanding shockwaves, a spark fountain, a light and
// a trail of burning embers along the path it carves around the ring.
//
//   const laser = createBossLaser();  parent.add(laser.group);
//   laser.update(dt, t, phase /* 'charge' | 'fire' | 'end' */, from, to, k /* 0..1 fade */, chargeP /* 0..1 */);
//   laser.dispose();
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const HOT = 0xfff0f6, MAGENTA = 0xff2a6d, DANGER = 0xff0055, VIOLET = 0xb84dff;

// ---- shared canvas textures (built once, never disposed) ----
let radialTex = null, stripeImg = null;
function getRadial() {
  if (radialTex) return radialTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.75)');
  gr.addColorStop(0.6, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  radialTex = new THREE.CanvasTexture(c);
  return radialTex;
}
function getStripeImage() {
  if (stripeImg) return stripeImg;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 128);
  // two bright diagonal bands with soft edges -> reads as spiralling energy once wrapped round a cylinder
  for (const off of [0, 64]) {
    const gr = g.createLinearGradient(0, off, 0, off + 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.45, 'rgba(255,255,255,.95)');
    gr.addColorStop(0.55, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.transform(1, 0, 0.9, 1, -40, 0); g.fillStyle = gr; g.fillRect(0, off, 140, 26); g.restore();
  }
  stripeImg = c;
  return c;
}
function stripeTex() {
  const t = new THREE.CanvasTexture(getStripeImage());
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const add = (color, opacity, map = null) => new THREE.MeshBasicMaterial({
  color, opacity, map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide, toneMapped: false, fog: false,
});

export function createBossLaser() {
  const group = new THREE.Group();
  group.name = 'boss_core_laser';
  const ownTextures = [];

  // ---------- beam (unit cylinder along +Y from the origin; scaled to the beam length) ----------
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true); cyl.translate(0, 0.5, 0);
  const beamAxis = new THREE.Group();          // positioned at the chest, rotated along the beam
  const beamLen = new THREE.Group();           // scaled along Y by the beam length
  beamAxis.add(beamLen); group.add(beamAxis);
  const layer = (mat, renderOrder) => { const m = new THREE.Mesh(cyl, mat); m.renderOrder = renderOrder; m.frustumCulled = false; beamLen.add(m); return m; };
  const glow = layer(add(DANGER, 0.16), 1);
  const s1t = stripeTex(), s2t = stripeTex(); ownTextures.push(s1t, s2t);
  const swirlB = layer(add(VIOLET, 0.32, s2t), 2);
  const swirlA = layer(add(0xff4f8b, 0.7, s1t), 3);
  const body = layer(add(MAGENTA, 0.85), 4);
  const core = layer(add(HOT, 1.0), 5);

  // pulse rings racing from the chest to the impact (in an unscaled copy of the beam frame)
  const pulseAxis = new THREE.Group(); group.add(pulseAxis);
  const torus = new THREE.TorusGeometry(1, 0.07, 6, 28);
  const pulses = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(torus, add(0xffc2d6, 0.8)); m.rotation.x = Math.PI / 2; m.renderOrder = 6;
    pulseAxis.add(m); pulses.push({ m, f: i / 5 });
  }

  // ---------- charge-up on the reactor core ----------
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), add(HOT, 0.95)); orb.renderOrder = 7;
  const orbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getRadial(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  group.add(orb, orbGlow);
  const N_IN = 46, inGeo = new THREE.BufferGeometry(), inPos = new Float32Array(N_IN * 3), inSeed = [];
  for (let i = 0; i < N_IN; i++) inSeed.push({ dir: new THREE.Vector3().randomDirection(), ph: Math.random() });
  inGeo.setAttribute('position', new THREE.BufferAttribute(inPos, 3));
  const inflow = new THREE.Points(inGeo, new THREE.PointsMaterial({ size: 0.22, map: getRadial(), color: 0xff7aa6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  inflow.frustumCulled = false; group.add(inflow);

  // targeting line + lock-on marker while charging
  const aimLen = new THREE.Group(); const aimAxis = new THREE.Group(); aimAxis.add(aimLen); group.add(aimAxis);
  const aimLine = new THREE.Mesh(cyl, add(DANGER, 0.4)); aimLine.frustumCulled = false; aimLen.add(aimLine);
  const marker = new THREE.Group(); group.add(marker);
  const markRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.3, 40), add(DANGER, 0.8)); markRing.rotation.x = -Math.PI / 2;
  const markDot = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), add(DANGER, 0.6)); markDot.rotation.x = -Math.PI / 2;
  marker.add(markRing, markDot);

  // ---------- impact ----------
  const impact = new THREE.Group(); group.add(impact);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 32), add(MAGENTA, 0.9, getRadial())); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.05;
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: getRadial(), color: 0xff6a9a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  flare.position.y = 0.5;
  impact.add(pool, flare);
  const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
  const shocks = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(ringGeo, add(0xff8fb3, 0.8)); m.rotation.x = -Math.PI / 2; m.position.y = 0.08;
    impact.add(m); shocks.push({ m, f: i / 3 });
  }
  const light = new THREE.PointLight(MAGENTA, 0, 16, 2); light.position.y = 1.2; impact.add(light);

  // spark fountain (world space)
  const N_SP = 90, spGeo = new THREE.BufferGeometry(), spPos = new Float32Array(N_SP * 3);
  const sparks = Array.from({ length: N_SP }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), life: 0 }));
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const sparkPts = new THREE.Points(spGeo, new THREE.PointsMaterial({ size: 0.2, map: getRadial(), color: 0xffd0e0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  sparkPts.frustumCulled = false; group.add(sparkPts);
  let sparkAcc = 0;

  // burning ember trail left on the ring
  const discGeo = new THREE.CircleGeometry(1, 24);
  const embers = Array.from({ length: 34 }, () => {
    const m = new THREE.Mesh(discGeo, add(0xff3a1a, 0, getRadial())); m.rotation.x = -Math.PI / 2; m.visible = false;
    group.add(m); return { m, age: 99 };
  });
  let emberAcc = 0, emberNext = 0;

  const dir = new THREE.Vector3(), q = new THREE.Quaternion(), tmp = new THREE.Vector3();
  const setAxis = (axis, from, to) => { dir.subVectors(to, from); const len = dir.length(); axis.position.copy(from); q.setFromUnitVectors(UP, dir.normalize()); axis.quaternion.copy(q); return len; };

  function update(dt, t, phase, from, to, k = 1, chargeP = 1) {
    const charging = phase === 'charge', firing = phase === 'fire', ending = phase === 'end';
    const live = firing || ending;

    // charge orb: grows, flickers harder as it fills
    const orbR = charging ? 0.18 + 0.7 * chargeP * chargeP : 0.85 * k;
    const flick = 1 + (charging ? 0.25 * chargeP : 0.12) * Math.sin(t * 47) + 0.08 * Math.sin(t * 13.3);
    orb.position.copy(from); orb.scale.setScalar(Math.max(0.001, orbR * flick));
    orbGlow.position.copy(from); orbGlow.scale.setScalar(Math.max(0.001, (charging ? 1 + 4 * chargeP : 5.5 * k) * flick));
    orbGlow.material.opacity = charging ? 0.35 + 0.6 * chargeP : 0.95 * k;
    inflow.visible = charging;
    if (charging) {
      for (let i = 0; i < N_IN; i++) {
        const s = inSeed[i], f = (s.ph + t * 1.6) % 1, r = 0.4 + 3.6 * (1 - f);
        inPos[i * 3] = from.x + s.dir.x * r; inPos[i * 3 + 1] = from.y + s.dir.y * r; inPos[i * 3 + 2] = from.z + s.dir.z * r;
      }
      inGeo.attributes.position.needsUpdate = true;
      inflow.material.opacity = 0.4 + 0.6 * chargeP;
    }

    // targeting line + marker (charge only)
    aimAxis.visible = marker.visible = charging;
    if (charging) {
      const len = setAxis(aimAxis, from, to);
      aimLen.scale.set(0.035 + 0.03 * chargeP, len, 0.035 + 0.03 * chargeP);
      aimLine.material.opacity = 0.25 + 0.35 * Math.abs(Math.sin(t * (8 + 14 * chargeP)));
      marker.position.set(to.x, to.y + 0.06, to.z);
      const ms = 1.6 - 0.6 * chargeP; marker.scale.setScalar(ms);
      markRing.rotation.z = t * 3;
      markRing.material.opacity = markDot.material.opacity = 0.35 + 0.5 * Math.abs(Math.sin(t * 12));
    }

    // beam
    beamAxis.visible = pulseAxis.visible = impact.visible = live;
    if (live) {
      const len = setAxis(beamAxis, from, to);
      pulseAxis.position.copy(beamAxis.position); pulseAxis.quaternion.copy(beamAxis.quaternion);
      beamLen.scale.set(1, len, 1);
      const w = k * (ending ? k : 1);
      const jit = () => 1 + (Math.random() - 0.5) * 0.18;
      core.scale.set(0.17 * w * (1 + 0.3 * Math.sin(t * 61)) * jit(), 1, 0.17 * w * (1 + 0.3 * Math.sin(t * 61)) * jit());
      body.scale.set(0.42 * w * (1 + 0.14 * Math.sin(t * 23)), 1, 0.42 * w * (1 + 0.14 * Math.sin(t * 23)));
      swirlA.scale.set(0.62 * w, 1, 0.62 * w); swirlA.rotation.y += dt * 9;
      swirlB.scale.set(0.82 * w, 1, 0.82 * w); swirlB.rotation.y -= dt * 6;
      glow.scale.set(1.35 * w * (1 + 0.1 * Math.sin(t * 9)), 1, 1.35 * w * (1 + 0.1 * Math.sin(t * 9)));
      s1t.repeat.set(2, len / 2.2); s1t.offset.y -= dt * 7.5;
      s2t.repeat.set(3, len / 3.5); s2t.offset.y -= dt * 4.5;
      body.material.opacity = 0.85 * k; core.material.opacity = k; glow.material.opacity = 0.16 * k * (1 + 0.3 * Math.sin(t * 17));
      swirlA.material.opacity = 0.7 * k; swirlB.material.opacity = 0.32 * k;
      for (const p of pulses) {
        p.f = (p.f + dt * 1.9) % 1;
        p.m.position.set(0, p.f * len, 0);
        const s = (0.55 + 0.55 * Math.sin(p.f * Math.PI)) * w; p.m.scale.set(s, s, s);
        p.m.material.opacity = 0.75 * k * Math.sin(p.f * Math.PI);
      }

      // impact
      impact.position.copy(to);
      pool.scale.setScalar(2.4 * w * (1 + 0.12 * Math.sin(t * 29)));
      pool.material.opacity = 0.9 * k;
      flare.scale.setScalar(5.5 * w * (1 + 0.15 * Math.sin(t * 37)));
      flare.material.opacity = 0.9 * k;
      for (const s of shocks) {
        s.f = (s.f + dt * 2.3) % 1;
        const r = 0.9 + 3.6 * s.f; s.m.scale.set(r, r, r);
        s.m.material.opacity = 0.8 * (1 - s.f) * k;
      }
      light.intensity = 38 * k * (0.85 + 0.3 * Math.random());

      // sparks: spray up and out from the impact
      if (firing) {
        sparkAcc += dt * 160;
        for (const sp of sparks) {
          if (sparkAcc < 1) break;
          if (sp.life > 0) continue;
          sparkAcc -= 1;
          sp.life = 0.35 + Math.random() * 0.4;
          sp.p.set(to.x + (Math.random() - 0.5) * 0.6, to.y + 0.1, to.z + (Math.random() - 0.5) * 0.6);
          tmp.randomDirection(); tmp.y = Math.abs(tmp.y) * 1.4 + 0.4;
          sp.v.copy(tmp).multiplyScalar(5 + Math.random() * 6);
        }
        sparkAcc = Math.min(sparkAcc, 4);
      }
      // embers: a glowing scorch every 0.07 s along the path
      if (firing && (emberAcc += dt) >= 0.07) {
        emberAcc = 0;
        const e = embers[emberNext]; emberNext = (emberNext + 1) % embers.length;
        e.age = 0; e.m.visible = true; e.m.position.set(to.x, to.y + 0.04, to.z);
        e.m.scale.setScalar(0.9 + Math.random() * 0.4);
      }
    } else {
      light.intensity = 0;
    }

    // sparks + embers keep animating (and fade out) even after the beam stops
    for (let i = 0; i < N_SP; i++) {
      const sp = sparks[i];
      if (sp.life > 0) {
        sp.life -= dt; sp.v.y -= 22 * dt; sp.p.addScaledVector(sp.v, dt);
        if (sp.life <= 0) sp.p.set(0, -999, 0);
      }
      spPos[i * 3] = sp.p.x; spPos[i * 3 + 1] = sp.p.y; spPos[i * 3 + 2] = sp.p.z;
    }
    spGeo.attributes.position.needsUpdate = true;
    for (const e of embers) {
      if (!e.m.visible) continue;
      e.age += dt;
      const f = e.age / 1.7;
      if (f >= 1) { e.m.visible = false; continue; }
      e.m.material.opacity = 0.75 * (1 - f) * (1 - f);
      e.m.material.color.setHSL(0.02 + 0.03 * (1 - f), 1, 0.35 + 0.2 * (1 - f));
    }
  }

  function dispose() {
    if (group.parent) group.parent.remove(group);
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) m.dispose();
    });
    for (const t of ownTextures) t.dispose();
  }

  return { group, update, dispose };
}
