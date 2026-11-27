// Everything the pilot sees: the sunset sky, the valley floor drawn as
// perspective strips, the rings, the clouds, the Cendrawasih herself, and
// the instruments. All of it is plain canvas 2D — no images, no network.

import { PALETTE, VIEW } from './config.js';
import { clamp, lerp } from './random.js';
import { routeCentre } from './terrain.js';

const STRIPS = 46;
const SEGMENTS = 14;

function makeSkyGradient(ctx, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.52);
  gradient.addColorStop(0, PALETTE.skyTop);
  gradient.addColorStop(0.55, PALETTE.skyMid);
  gradient.addColorStop(0.88, PALETTE.skyLow);
  gradient.addColorStop(1, PALETTE.horizonGlow);
  return gradient;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = VIEW.width;
    this.height = VIEW.height;
    this.horizonY = Math.round(VIEW.height * VIEW.horizon);
    this.cx = VIEW.width / 2;
  }

  /** Fit the fixed 1280x720 stage into whatever the browser window is. */
  resize(cssWidth, cssHeight) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.scale = Math.min(this.canvas.width / VIEW.width, this.canvas.height / VIEW.height);
    this.offsetX = (this.canvas.width - VIEW.width * this.scale) / 2;
    this.offsetY = (this.canvas.height - VIEW.height * this.scale) / 2;
  }

  begin() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10142a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
  }

  /** Project a world point (distance ahead z, sideways x, height y) to the screen. */
  project(z, x, y, camX, camY) {
    const scale = VIEW.focal / Math.max(1, z);
    return {
      x: this.cx + (x - camX) * scale,
      y: this.horizonY + (camY - y) * scale,
      scale,
    };
  }

  drawSky(sunX, sunY) {
    const ctx = this.ctx;
    ctx.fillStyle = makeSkyGradient(ctx, this.height);
    ctx.fillRect(0, 0, this.width, this.horizonY + 2);
    // The low sun, with a soft halo.
    const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    halo.addColorStop(0, PALETTE.sunGlow);
    halo.addColorStop(0.35, 'rgba(255, 158, 87, 0.45)');
    halo.addColorStop(1, 'rgba(255, 158, 87, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Two far ridge silhouettes, so the horizon is never a flat line. */
  drawDistantRidges(time) {
    const ctx = this.ctx;
    const layers = [
      { amp: 46, base: 8, colour: 'rgba(74, 58, 110, 0.85)', speed: 0.0016 },
      { amp: 30, base: 26, colour: 'rgba(52, 44, 88, 0.95)', speed: 0.0026 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.colour;
      ctx.beginPath();
      ctx.moveTo(0, this.horizonY + 2);
      for (let x = 0; x <= this.width; x += 16) {
        const wobble =
          Math.sin(x * layer.speed * 6 + time * 0.01) * layer.amp * 0.5 +
          Math.sin(x * layer.speed * 13 + 2.1) * layer.amp * 0.35 +
          Math.sin(x * layer.speed * 29 + 4.4) * layer.amp * 0.15;
        ctx.lineTo(x, this.horizonY - layer.base - wobble);
      }
      ctx.lineTo(this.width, this.horizonY + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** The valley floor, drawn far-to-near as perspective strips. Strip boundaries
   * share their heights exactly, so the ground has no cracks or sawtooth edges. */
  drawGround(plane, terrain) {
    const ctx = this.ctx;
    const camX = plane.x;
    const camY = plane.y + 7;
    const near = VIEW.near;
    const far = VIEW.far;
    const ratio = Math.pow(far / near, 1 / STRIPS);
    const columns = SEGMENTS + 1;
    // Boundary heights: for every strip edge and every screen column, the
    // ground height where that column meets that edge's distance.
    const heights = [];
    for (let i = 0; i <= STRIPS; i += 1) {
      const z = near * Math.pow(ratio, i);
      const scale = VIEW.focal / z;
      const halfSpan = (this.width / 2 + 60) / scale;
      const row = [];
      for (let j = 0; j < columns; j += 1) {
        const wx = camX - halfSpan + (j / SEGMENTS) * halfSpan * 2;
        row.push(terrain.groundHeight(plane.s + z, wx));
      }
      heights.push({ z, scale, halfSpan, row });
    }
    // Strips run far to near so nearer ground paints over farther ground.
    for (let i = STRIPS - 1; i >= 0; i -= 1) {
      const farEdge = heights[i + 1];
      const nearEdge = heights[i];
      const zmid = (farEdge.z + nearEdge.z) / 2;
      const s = plane.s + zmid;
      for (let j = 0; j < SEGMENTS; j += 1) {
        const wx0 = camX - farEdge.halfSpan + (j / SEGMENTS) * farEdge.halfSpan * 2;
        const wx1 = camX - farEdge.halfSpan + ((j + 1) / SEGMENTS) * farEdge.halfSpan * 2;
        const wxc = (wx0 + wx1) / 2;
        const top = this.project(farEdge.z, wx0, farEdge.row[j], camX, camY);
        const topRight = this.project(farEdge.z, wx1, farEdge.row[j + 1], camX, camY);
        const bottomRight = this.project(nearEdge.z, wx1, nearEdge.row[j + 1], camX, camY);
        const bottom = this.project(nearEdge.z, wx0, nearEdge.row[j], camX, camY);
        let colour = terrain.groundColour(s, wxc);
        const strip = terrain.stripAt(s, wxc);
        if (strip && Math.abs(wxc - strip.centre) <= 13) {
          colour = PALETTE.tarmac;
          // Centreline dashes, one per 18 metres of strip.
          if (Math.abs(wxc - strip.centre) < 1.1 && Math.floor(s / 18) % 2 === 0) colour = PALETTE.tarmacLine;
          // Threshold bars at the strip's start.
          if (s - strip.start < 24 && Math.abs(wxc - strip.centre) > 3) colour = PALETTE.tarmacLine;
        }
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(topRight.x, topRight.y);
        ctx.lineTo(bottomRight.x, bottomRight.y);
        ctx.lineTo(bottom.x, bottom.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // The haze where the ground meets the sky softens the far edge.
    const haze = ctx.createLinearGradient(0, this.horizonY - 60, 0, this.horizonY + 40);
    haze.addColorStop(0, 'rgba(247, 200, 115, 0)');
    haze.addColorStop(1, 'rgba(247, 200, 115, 0.28)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, this.horizonY - 60, this.width, 100);
  }

  /** The glowing rings, near to far, with the next one named. */
  drawRings(plane, terrain, time) {
    const ctx = this.ctx;
    const camX = plane.x;
    const camY = plane.y + 7;
    const next = terrain.nextRing();
    for (const ring of terrain.rings) {
      if (ring.passed) continue;
      const z = ring.s - plane.s;
      if (z < 8 || z > VIEW.far) continue;
      const p = this.project(z, ring.x, ring.y, camX, camY);
      const radius = 16 * p.scale;
      if (radius < 2) continue;
      const pulse = 0.75 + Math.sin(time * 3 + ring.s) * 0.25;
      ctx.lineWidth = Math.max(2, radius * 0.22);
      ctx.strokeStyle = `rgba(255, 140, 46, ${0.5 * pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.5, radius * 0.09);
      ctx.strokeStyle = PALETTE.ring;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (ring === next) {
        ctx.fillStyle = PALETTE.hudInk;
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(10, 12, 30, 0.85)';
        ctx.shadowBlur = 5;
        const distance = Math.max(0, Math.round(z));
        ctx.fillText(`RING — ${distance} m`, p.x, p.y - radius - 12);
        ctx.shadowBlur = 0;
      }
    }
  }

  /** Puffy clouds drifting over the valley. */
  drawClouds(plane, terrain, time) {
    const ctx = this.ctx;
    const camX = plane.x;
    const camY = plane.y + 7;
    for (const cloud of terrain.clouds) {
      const drift = Math.sin(time * 0.05 + cloud.s) * 8;
      const z = cloud.s - plane.s;
      if (z < 20 || z > VIEW.far) continue;
      const p = this.project(z, cloud.x + drift, cloud.y, camX, camY);
      const size = cloud.scale * p.scale;
      if (size < 3) continue;
      ctx.fillStyle = 'rgba(255, 244, 224, 0.85)';
      for (const [dx, dy, r] of [
        [0, 0, 1],
        [-0.9, 0.15, 0.7],
        [0.9, 0.18, 0.75],
        [-0.4, -0.35, 0.6],
        [0.5, -0.3, 0.65],
      ]) {
        ctx.beginPath();
        ctx.ellipse(p.x + dx * size, p.y + dy * size, r * size, r * size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Smoke columns marking the courier's drop fields. */
  drawDropSmoke(plane, terrain, time) {
    const ctx = this.ctx;
    const camX = plane.x;
    const camY = plane.y + 7;
    for (const drop of terrain.drops) {
      if (drop.done) continue;
      const z = drop.s - plane.s;
      if (z < 10 || z > VIEW.far) continue;
      const ground = terrain.groundHeight(drop.s, drop.x);
      const base = this.project(z, drop.x, ground, camX, camY);
      const top = this.project(z, drop.x, ground + 90, camX, camY);
      const width = Math.max(2, 26 * base.scale);
      const gradient = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      gradient.addColorStop(0, 'rgba(240, 240, 240, 0.85)');
      gradient.addColorStop(1, 'rgba(240, 240, 240, 0.05)');
      ctx.fillStyle = gradient;
      const wobble = Math.sin(time * 1.3 + drop.s) * width * 0.25;
      ctx.beginPath();
      ctx.moveTo(base.x - width / 2, base.y);
      ctx.lineTo(top.x - width / 4 + wobble, top.y);
      ctx.lineTo(top.x + width / 4 + wobble, top.y);
      ctx.lineTo(base.x + width / 2, base.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.hudInk;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(drop.name.toUpperCase(), base.x, base.y + 18);
    }
  }

  /** The Cendrawasih from behind and slightly above, banking with the stick.
   * The tail is nearest the camera (bottom of the sprite), the nose points
   * away up the valley (top), and the wings carry the sunset-orange tips. */
  drawPlane(plane, time) {
    const ctx = this.ctx;
    const px = this.cx;
    const py = this.horizonY + 168 + plane.pitch * 1.4;
    const bank = (-plane.roll * Math.PI) / 180;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(bank);
    const span = 300;
    // Wings: cream, tapered, with a little dihedral toward the tips.
    ctx.fillStyle = '#f3e6c8';
    ctx.beginPath();
    ctx.moveTo(-span / 2, 2);
    ctx.lineTo(-30, -18);
    ctx.lineTo(30, -18);
    ctx.lineTo(span / 2, 2);
    ctx.lineTo(span / 2 - 16, 20);
    ctx.lineTo(-span / 2 + 16, 20);
    ctx.closePath();
    ctx.fill();
    // Sunset-orange wingtips.
    ctx.fillStyle = '#e0703a';
    ctx.beginPath();
    ctx.moveTo(-span / 2, 2);
    ctx.lineTo(-span / 2 + 36, -1);
    ctx.lineTo(-span / 2 + 32, 19);
    ctx.lineTo(-span / 2 + 16, 20);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(span / 2, 2);
    ctx.lineTo(span / 2 - 36, -1);
    ctx.lineTo(span / 2 - 32, 19);
    ctx.lineTo(span / 2 - 16, 20);
    ctx.closePath();
    ctx.fill();
    // Wing spar line, for a built look.
    ctx.strokeStyle = 'rgba(27, 35, 64, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-span / 2 + 20, 8);
    ctx.lineTo(span / 2 - 20, 8);
    ctx.stroke();
    // Fuselage: teal, broad at the tail, tapering to the nose.
    ctx.fillStyle = '#2e6f8e';
    ctx.beginPath();
    ctx.moveTo(-36, 72);
    ctx.lineTo(-30, -34);
    ctx.quadraticCurveTo(0, -58, 30, -34);
    ctx.lineTo(36, 72);
    ctx.quadraticCurveTo(0, 84, -36, 72);
    ctx.closePath();
    ctx.fill();
    // Cream cheatline down the fuselage.
    ctx.fillStyle = '#f3e6c8';
    ctx.beginPath();
    ctx.moveTo(-30, 8);
    ctx.lineTo(30, 8);
    ctx.lineTo(32, 20);
    ctx.lineTo(-32, 20);
    ctx.closePath();
    ctx.fill();
    // Cockpit windows, looking back at the pilot's view.
    ctx.fillStyle = '#1b2340';
    ctx.beginPath();
    ctx.moveTo(-20, -30);
    ctx.lineTo(20, -30);
    ctx.lineTo(15, -8);
    ctx.lineTo(-15, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.moveTo(-20, -30);
    ctx.lineTo(-4, -30);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-15, -8);
    ctx.closePath();
    ctx.fill();
    // Tailplane, at the tail end nearest the camera.
    ctx.fillStyle = '#2e6f8e';
    ctx.beginPath();
    ctx.moveTo(-96, 56);
    ctx.lineTo(-22, 44);
    ctx.lineTo(22, 44);
    ctx.lineTo(96, 56);
    ctx.lineTo(80, 70);
    ctx.lineTo(-80, 70);
    ctx.closePath();
    ctx.fill();
    // Fin, rising from the tail toward the viewer.
    ctx.fillStyle = '#2e6f8e';
    ctx.beginPath();
    ctx.moveTo(-10, 48);
    ctx.lineTo(0, 84);
    ctx.lineTo(12, 48);
    ctx.closePath();
    ctx.fill();
    // Registration on the fuselage.
    ctx.fillStyle = '#f3e6c8';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PK-SKY', 0, 44);
    // Nav lights: red left, green right, blinking white tail.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-span / 2 + 8, 10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4dff88';
    ctx.beginPath();
    ctx.arc(span / 2 - 8, 10, 4, 0, Math.PI * 2);
    ctx.fill();
    if (Math.floor(time * 1.6) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 78, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gear, when it is down.
    if (plane.gearDown) {
      ctx.strokeStyle = '#1b2340';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-18, 72);
      ctx.lineTo(-18, 90);
      ctx.moveTo(18, 72);
      ctx.lineTo(18, 90);
      ctx.stroke();
      ctx.fillStyle = '#11141b';
      ctx.beginPath();
      ctx.arc(-18, 94, 6, 0, Math.PI * 2);
      ctx.arc(18, 94, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- Instruments and menus -------------------------------------------------

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  drawCompass(heading) {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const y = 26;
    this.panel(cx - 190, 8, 380, 56);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 186, 10, 372, 40);
    ctx.clip();
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let d = -180; d <= 180; d += 5) {
      let deg = Math.round(heading + d);
      deg = ((deg % 360) + 360) % 360;
      const x = cx + d * 2.4;
      if (x < cx - 190 || x > cx + 190) continue;
      const major = deg % 45 === 0;
      ctx.strokeStyle = major ? PALETTE.hudInk : PALETTE.hudDim;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x, y + (major ? 20 : 14));
      ctx.stroke();
    }
    ctx.restore();
    // Cardinal labels, placed by their own angle from the heading.
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const cardinals = [
      [0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'],
      [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'],
    ];
    for (const [deg, label] of cardinals) {
      let d = deg - heading;
      d = ((d + 540) % 360) - 180;
      const x = cx + d * 2.4;
      if (x < cx - 178 || x > cx + 178) continue;
      ctx.fillText(label, x, y + 34);
    }
    // The lubber line and the current heading.
    ctx.fillStyle = PALETTE.ring;
    ctx.beginPath();
    ctx.moveTo(cx - 7, 8);
    ctx.lineTo(cx + 7, 8);
    ctx.lineTo(cx, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(String(Math.round(heading)).padStart(3, '0') + '°', cx, 84);
  }

  drawAirspeed(plane) {
    const ctx = this.ctx;
    this.panel(16, 8, 150, 76);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('AIRSPEED', 28, 26);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(String(plane.knots()), 28, 60);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('kt', 96, 60);
    const vs = plane.verticalSpeed * 196.85; // m/s to ft/min
    ctx.fillStyle = vs > 60 ? '#8fe388' : vs < -60 ? '#ff9a7a' : PALETTE.hudDim;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText((vs >= 0 ? '+' : '') + Math.round(vs) + ' fpm', 28, 76);
  }

  drawAltitude(plane, terrain) {
    const ctx = this.ctx;
    this.panel(this.width - 166, 8, 150, 76);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ALTITUDE', this.width - 154, 26);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(String(plane.feet()), this.width - 154, 60);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('ft', this.width - 66, 60);
    const agl = Math.max(0, Math.round((plane.y - terrain.groundHeight(plane.s, plane.x)) * 3.281));
    ctx.fillStyle = agl < 164 ? '#ffb35c' : PALETTE.hudDim;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('AGL ' + agl + ' ft', this.width - 154, 76);
  }

  /** Artificial horizon: sky and ground split by the bank angle, ladder by pitch. */
  drawAttitude(plane) {
    const ctx = this.ctx;
    const cx = 92;
    const cy = this.height - 92;
    const r = 62;
    this.panel(cx - 76, cy - 76, 152, 152);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate((-plane.roll * Math.PI) / 180);
    ctx.translate(0, plane.pitch * 2.2);
    ctx.fillStyle = '#7a9cc6';
    ctx.fillRect(-r - 4, -r - 60, r * 2 + 8, r + 60);
    ctx.fillStyle = '#8a6b46';
    ctx.fillRect(-r - 4, 0, r * 2 + 8, r + 60);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    // Fixed wings of the symbol, always level with the screen.
    ctx.strokeStyle = PALETTE.ring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx + 34, cy);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ring;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATTITUDE', cx, cy - r - 8);
  }

  drawThrottleFuel(plane) {
    const ctx = this.ctx;
    const x = this.width - 166;
    const y = this.height - 168;
    this.panel(x, y, 150, 152);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('THROTTLE', x + 12, y + 22);
    // Throttle bar.
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 12, y + 30, 24, 54);
    ctx.fillStyle = '#ffb35c';
    const th = plane.throttle * 54;
    ctx.fillRect(x + 12, y + 30 + (54 - th), 24, th);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(Math.round(plane.throttle * 100) + '%', x + 44, y + 62);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('FUEL', x + 12, y + 136);
    const fuelW = 126 * (plane.fuel / 100);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 12, y + 142, 126, 10);
    ctx.fillStyle = plane.fuel < 20 ? '#ff5c5c' : plane.fuel < 45 ? '#ffb35c' : '#8fe388';
    ctx.fillRect(x + 12, y + 142, fuelW, 10);
    ctx.fillStyle = plane.gearDown ? '#8fe388' : PALETTE.hudDim;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('GEAR ' + (plane.gearDown ? 'DOWN' : 'UP'), x + 12, y + 102);
    ctx.fillStyle = plane.flaps ? '#8fe388' : PALETTE.hudDim;
    ctx.fillText('FLAPS ' + (plane.flaps ? 'ON' : 'OFF'), x + 12, y + 118);
  }

  drawObjective(mission, terrain, plane) {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mission.objective(terrain, plane), this.width / 2, 106);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '13px system-ui, sans-serif';
    const minutes = Math.floor(mission.elapsed / 60);
    const seconds = Math.floor(mission.elapsed % 60);
    ctx.fillText(
      `SCORE ${mission.score}   ·   ${minutes}:${String(seconds).padStart(2, '0')}   ·   DAMAGE ${Math.round(plane.damage)}%`,
      this.width / 2,
      126,
    );
  }

  drawWarnings(plane, mission, time) {
    const ctx = this.ctx;
    const warnings = [];
    if (plane.speed < 26 && plane.mode === 'flying') warnings.push('STALL — NOSE DOWN, POWER UP');
    if (plane.fuel < 20 && plane.fuel > 0) warnings.push('LOW FUEL');
    if (plane.fuel <= 0) warnings.push('FUEL EMPTY — GLIDING');
    if (plane.gearDown && plane.speed > 55) warnings.push('GEAR OVERSPEED');
    if (plane.damage > 60) warnings.push('AIRFRAME DAMAGE ' + Math.round(plane.damage) + '%');
    if (warnings.length === 0) return;
    if (Math.floor(time * 2.4) % 2 === 0) return; // blink
    ctx.fillStyle = '#ff5c5c';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(warnings.join('   ·   '), this.width / 2, 150);
  }

  drawMessage(mission) {
    if (!mission.message || mission.messageTime <= 0) return;
    const ctx = this.ctx;
    const alpha = Math.min(1, mission.messageTime);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(mission.message).width + 36;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(this.width / 2 - w / 2, 168, w, 40, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudInk;
    ctx.fillText(mission.message, this.width / 2, 194);
    ctx.restore();
  }

  drawVignette() {
    const ctx = this.ctx;
    const gradient = ctx.createRadialGradient(
      this.width / 2, this.height / 2, this.height * 0.42,
      this.width / 2, this.height / 2, this.height * 0.95,
    );
    gradient.addColorStop(0, 'rgba(10, 12, 30, 0)');
    gradient.addColorStop(1, 'rgba(10, 12, 30, 0.42)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  button(input, x, y, w, h, label, onClick, primary = false) {
    const ctx = this.ctx;
    const hover =
      input.mouseX >= x && input.mouseX <= x + w && input.mouseY >= y && input.mouseY <= y + h;
    ctx.fillStyle = primary ? (hover ? '#ff9e57' : '#e0703a') : hover ? 'rgba(255,233,176,0.25)' : PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = primary ? '#1b2340' : PALETTE.hudInk;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 6);
    input.addButton(x, y, w, h, onClick);
  }

  drawTitle(best, missions, input, onPick) {
    const ctx = this.ctx;
    // Dusk wash over the vista behind the title.
    ctx.fillStyle = 'rgba(16, 20, 42, 0.45)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('SKY COURIER', this.width / 2, 150);
    ctx.fillStyle = PALETTE.ring;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('— KE P U L A U A N   R U N —', this.width / 2, 192);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('A bush-plane courier over the island valleys at sunset. Fly the mail route, land the strips, mind the fuel.', this.width / 2, 226);
    const cardW = 340;
    const cardH = 168;
    const gap = 28;
    const total = cardW * 3 + gap * 2;
    const startX = (this.width - total) / 2;
    missions.forEach((mission, index) => {
      const x = startX + index * (cardW + gap);
      const y = 268;
      this.panel(x, y, cardW, cardH);
      ctx.fillStyle = PALETTE.hudInk;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(mission.name, x + cardW / 2, y + 38);
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = '14px system-ui, sans-serif';
      this.wrapText(mission.tagline, x + 18, y + 66, cardW - 36, 19);
      this.button(input, x + 70, y + 118, cardW - 140, 36, 'Fly this sortie', () => onPick(mission.id), true);
    });
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Arrows or WASD fly · Shift / Ctrl throttle · G gear · F flaps · Space drop parcel · P pause · M mute', this.width / 2, 486);
    ctx.fillText('Mouse steers too: hold the mouse button and drag. Click the cards to choose a sortie.', this.width / 2, 510);
    if (best > 0) {
      ctx.fillStyle = PALETTE.ring;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText('Best score so far: ' + best, this.width / 2, 548);
    }
    ctx.fillStyle = 'rgba(185, 196, 214, 0.7)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('An original game: the Cendrawasih, her valley and her villages are invented, and every sound is synthesised live.', this.width / 2, 690);
  }

  wrapText(text, x, y, maxWidth, lineHeight) {
    const ctx = this.ctx;
    const words = text.split(' ');
    let line = '';
    let cy = y;
    ctx.textAlign = 'left';
    for (const word of words) {
      const trial = line ? line + ' ' + word : word;
      if (ctx.measureText(trial).width > maxWidth && line) {
        ctx.fillText(line, x, cy);
        line = word;
        cy += lineHeight;
      } else {
        line = trial;
      }
    }
    if (line) ctx.fillText(line, x, cy);
    ctx.textAlign = 'center';
  }

  drawBriefing(mission, input, onFly, onBack) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(16, 20, 42, 0.55)';
    ctx.fillRect(0, 0, this.width, this.height);
    this.panel(this.width / 2 - 360, 150, 720, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(mission.def.name, this.width / 2, 210);
    ctx.fillStyle = PALETTE.ring;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(mission.def.tagline, this.width / 2, 240);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '16px system-ui, sans-serif';
    this.wrapText(mission.def.briefing, this.width / 2 - 320, 280, 640, 23);
    ctx.textAlign = 'center';
    this.button(input, this.width / 2 - 220, 408, 200, 44, 'Back', onBack);
    this.button(input, this.width / 2 + 20, 408, 200, 44, 'Take off', onFly, true);
  }

  drawPause(input, onResume, onRestart, onQuit) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(16, 20, 42, 0.6)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', this.width / 2, 260);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('The valley waits. The fuel does not — well, right now it does.', this.width / 2, 292);
    this.button(input, this.width / 2 - 110, 330, 220, 44, 'Resume', onResume, true);
    this.button(input, this.width / 2 - 110, 388, 220, 44, 'Restart sortie', onRestart);
    this.button(input, this.width / 2 - 110, 446, 220, 44, 'Choose sortie', onQuit);
  }

  drawDebrief(mission, best, input, onAgain, onChoose) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(16, 20, 42, 0.62)';
    ctx.fillRect(0, 0, this.width, this.height);
    this.panel(this.width / 2 - 330, 170, 660, 320);
    ctx.textAlign = 'center';
    ctx.fillStyle = mission.won ? '#8fe388' : '#ff9a7a';
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillText(mission.won ? 'SORTIE COMPLETE' : 'SORTIE OVER', this.width / 2, 232);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(mission.endReason, this.width / 2, 264);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '15px system-ui, sans-serif';
    const lines = [];
    if (mission.def.id === 'rings') lines.push(`Rings threaded: ${mission.ringsHit} of 12`);
    if (mission.def.id === 'hop') lines.push(`Strips landed: ${mission.landings} of 3`);
    if (mission.def.id === 'courier') lines.push(`Parcels delivered: ${mission.dropsHit} of 3`);
    const minutes = Math.floor(mission.elapsed / 60);
    const seconds = Math.floor(mission.elapsed % 60);
    lines.push(`Time: ${minutes}:${String(seconds).padStart(2, '0')}`);
    lines.forEach((line, index) => ctx.fillText(line, this.width / 2, 296 + index * 24));
    ctx.fillStyle = PALETTE.ring;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('SCORE ' + mission.score, this.width / 2, 296 + lines.length * 24 + 14);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Best on this machine: ' + Math.max(best, mission.score), this.width / 2, 296 + lines.length * 24 + 40);
    this.button(input, this.width / 2 - 220, 428, 200, 44, 'Choose sortie', onChoose);
    this.button(input, this.width / 2 + 20, 428, 200, 44, 'Fly again', onAgain, true);
  }

  drawCrashBanner(plane) {
    const ctx = this.ctx;
    ctx.fillStyle = '#ff5c5c';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRASHED', this.width / 2, 250);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(plane.crashCause, this.width / 2, 282);
  }
}
