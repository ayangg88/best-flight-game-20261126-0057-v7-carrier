// Everything the player sees, drawn on one 2D canvas. Two views: a chase
// camera behind the jet, and a cockpit view through the windscreen (C key).
// The scene is a night storm: a black sea, a lit carrier deck ahead, rain,
// lightning, and the Fresnel lens "meatball" that tells the pilot where the
// glideslope is. The bottom of the screen is always the lit instrument
// panel: airspeed, altitude, heading, AOA indexer, fuel, and the ball.

import { FIELD, PALETTE, SINK_WARN_FPM, WIRES } from './config.js';
import { aoaState, glideError, PHASE_DEBRIEF, PHASE_FINAL, PHASE_FLY, PHASE_TITLE } from './sim.js';
import { clamp } from './random.js';

const W = FIELD.width;
const H = FIELD.height;
const PANEL_TOP = 566;
const HORIZON_Y = 330;

/** Draw text centred at (x, y). */
function text(ctx, str, x, y, size, color, font = 'system-ui, sans-serif', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function leftText(ctx, str, x, y, size, color, weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** A rounded rectangle path, for panels and gauges. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The sky: a dark gradient, storm clouds, and the lightning wash. */
function drawSky(ctx, sim, flash) {
  const grad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, HORIZON_Y + 2);
  if (flash > 0) {
    ctx.fillStyle = `rgba(190, 210, 255, ${clamp(flash * 2.2, 0, 0.55)})`;
    ctx.fillRect(0, 0, W, HORIZON_Y + 2);
  }
  // Storm clouds: slow dark bellies with lit rims when lightning fires.
  const t = sim.state.time;
  for (let i = 0; i < 7; i += 1) {
    const cx = ((i * 211 + t * (6 + i * 2)) % 1500) - 110;
    const cy = 30 + i * 26;
    const rx = 190 + i * 22;
    ctx.fillStyle = PALETTE.cloudDark;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, 34 + i * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? 'rgba(200, 220, 255, 0.5)' : PALETTE.cloudEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 8, rx, 26 + i * 3, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  // A fork of lightning, far off to port, when the flash fires.
  if (flash > 0.04) {
    ctx.strokeStyle = `rgba(230, 240, 255, ${clamp(flash * 3, 0, 0.9)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(150, 40);
    ctx.lineTo(138, 110);
    ctx.lineTo(158, 160);
    ctx.lineTo(140, 230);
    ctx.lineTo(152, 300);
    ctx.stroke();
  }
}

/** The sea: dark water, moving swell lines and a foam wake behind the ship. */
function drawSea(ctx, sim, flash) {
  const grad = ctx.createLinearGradient(0, HORIZON_Y, 0, H);
  grad.addColorStop(0, PALETTE.seaMid);
  grad.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, HORIZON_Y, W, H - HORIZON_Y);
  const t = sim.state.time;
  ctx.strokeStyle = 'rgba(140, 180, 210, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i += 1) {
    const y = HORIZON_Y + 18 + i * 26;
    const phase = t * (0.5 + i * 0.13) + i * 2.1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) {
      const yy = y + Math.sin(x / 170 + phase) * (3 + i);
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Whitecaps catching the deck lights near the ship.
  ctx.fillStyle = `rgba(160, 200, 220, ${0.10 + flash * 0.4})`;
  for (let i = 0; i < 14; i += 1) {
    const x = 480 + ((i * 97 + t * 30) % 320);
    const y = HORIZON_Y + 60 + ((i * 53) % 260);
    ctx.fillRect(x, y, 26 + (i % 3) * 10, 2);
  }
  // The carrier's wake: a widening foam V behind the stern.
  ctx.fillStyle = 'rgba(180, 210, 225, 0.20)';
  ctx.beginPath();
  ctx.moveTo(560, 420);
  ctx.lineTo(720, 420);
  ctx.lineTo(860, 700);
  ctx.lineTo(420, 700);
  ctx.closePath();
  ctx.fill();
}

/**
 * The carrier, drawn in perspective from the jet's chase camera: the deck
 * is a trapezoid whose far end sits at the vanishing point; the island
 * stands to starboard, the Fresnel lens to port, and the landing area is
 * marked by its amber centreline and the four wires.
 */
function drawCarrier(ctx, sim, view) {
  const s = sim.state;
  const pitch = sim.deckPitchDeg();
  const heave = sim.deckHeightFt();
  const scale = clamp(1.15 - s.distanceNm * 0.28, 0.42, 1.05);
  const cx = W / 2 + s.lateralFt * -1.4 * scale + s.headingDeg * 6;
  const deckY = HORIZON_Y + 96 - heave * 0.9 * scale;
  const topW = 150 * scale;
  const botW = 430 * scale;
  const topY = deckY;
  const botY = deckY + 210 * scale;

  ctx.save();
  ctx.translate(cx, 0);
  ctx.rotate((pitch * Math.PI) / 180 * 0.4);

  // Hull below the deck.
  ctx.fillStyle = '#10151f';
  ctx.beginPath();
  ctx.moveTo(-botW * 0.92, botY + 6);
  ctx.lineTo(botW * 0.92, botY + 6);
  ctx.lineTo(botW * 0.55, botY + 74);
  ctx.lineTo(-botW * 0.55, botY + 74);
  ctx.closePath();
  ctx.fill();

  // The deck itself.
  ctx.fillStyle = PALETTE.deck;
  ctx.beginPath();
  ctx.moveTo(-topW, topY);
  ctx.lineTo(topW, topY);
  ctx.lineTo(botW, botY);
  ctx.lineTo(-botW, botY);
  ctx.closePath();
  ctx.fill();

  // Deck edge lights: green down the starboard side, red to port.
  for (let i = 0; i <= 10; i += 1) {
    const f = i / 10;
    const y = topY + (botY - topY) * f;
    const half = topW + (botW - topW) * f;
    ctx.fillStyle = '#39e75f';
    ctx.beginPath();
    ctx.arc(half - 4, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4b3e';
    ctx.beginPath();
    ctx.arc(-half + 4, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Landing-area centreline: amber dashes running up the angled deck.
  ctx.strokeStyle = PALETTE.deckLine;
  ctx.lineWidth = 4 * scale + 1;
  ctx.setLineDash([26 * scale + 8, 18 * scale + 6]);
  ctx.beginPath();
  ctx.moveTo(-topW * 0.28, topY + 6);
  ctx.lineTo(-botW * 0.28, botY - 8);
  ctx.stroke();
  ctx.setLineDash([]);

  // The four arrestor wires across the landing area.
  ctx.strokeStyle = '#e8eef7';
  ctx.lineWidth = 2;
  for (let i = 0; i < WIRES.length; i += 1) {
    const f = 0.18 + (WIRES[i] / 1000) * 0.62;
    const y = topY + (botY - topY) * f;
    const half = topW + (botW - topW) * f;
    ctx.beginPath();
    ctx.moveTo(-half * 0.62, y);
    ctx.lineTo(half * 0.30, y);
    ctx.stroke();
  }

  // The island superstructure, starboard, with lit windows and a mast.
  const ix = topW + 26 * scale;
  const iw = 74 * scale;
  const ih = 96 * scale;
  ctx.fillStyle = PALETTE.island;
  ctx.fillRect(ix, topY - ih + 40 * scale, iw, ih);
  ctx.fillStyle = PALETTE.island;
  ctx.fillRect(ix + iw * 0.18, topY - ih + 8 * scale, iw * 0.64, 34 * scale);
  ctx.strokeStyle = '#5a6b84';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ix + iw / 2, topY - ih + 8 * scale);
  ctx.lineTo(ix + iw / 2, topY - ih - 26 * scale);
  ctx.stroke();
  ctx.fillStyle = PALETTE.islandLight;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      ctx.fillRect(ix + 8 * scale + c * 16 * scale, topY - ih + 52 * scale + r * 16 * scale, 9 * scale, 7 * scale);
    }
  }
  // The masthead light, blinking.
  if (Math.floor(s.time * 1.4) % 2 === 0) {
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(ix + iw / 2, topY - ih - 28 * scale, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // The Fresnel lens ("meatball") on the port side, with its datum lights.
  const lx = -topW - 34 * scale;
  const ly = topY + 26 * scale;
  const err = glideError(s.altitudeFt, Math.max(s.distanceNm, 0.05));
  const ballY = ly - err * 34;
  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(lx - 12, ly - 46, 24, 96);
  ctx.fillStyle = '#39e75f';
  ctx.fillRect(lx - 16, ly - 3, 7, 6);
  ctx.fillRect(lx + 9, ly - 3, 7, 6);
  const ballColor = err > 0.35 ? PALETTE.meatballRed : err < -0.35 ? PALETTE.meatballRed : PALETTE.meatballAmber;
  ctx.fillStyle = ballColor;
  ctx.beginPath();
  ctx.arc(lx, clamp(ballY, ly - 44, ly + 44), 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 176, 46, 0.25)';
  ctx.beginPath();
  ctx.arc(lx, clamp(ballY, ly - 44, ly + 44), 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Distance-to-go, kept clear of the jet at the top of the frame.
  if (view === 'chase' && s.phase === PHASE_FLY) {
    text(ctx, `${s.distanceNm.toFixed(2)} NM TO THE DECK`, W / 2, 52, 18, 'rgba(232, 238, 247, 0.85)');
  }
}

/** The jet from behind: fuselage, swept wings, tail, hook, burner glow. */
function drawJet(ctx, sim, view) {
  const s = sim.state;
  const jx = W / 2 + s.lateralFt * 0.9 - s.headingDeg * 4;
  const jy = 430 - (s.altitudeFt - 40) * 0.16 + s.verticalFpm * 0.004;
  const roll = (s.bankDeg * Math.PI) / 180;
  const scale = 1.05;

  ctx.save();
  ctx.translate(jx, clamp(jy, 300, 470));
  ctx.rotate(roll * 0.5);

  // Afterburner glow when the throttle is high.
  if (s.throttle > 0.7) {
    const glow = ctx.createRadialGradient(0, 26, 2, 0, 26, 46 + s.throttle * 30);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.9)');
    glow.addColorStop(0.5, 'rgba(255, 120, 40, 0.45)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 30, 34, 40, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wings, swept back, seen from behind.
  ctx.fillStyle = PALETTE.jetDark;
  ctx.beginPath();
  ctx.moveTo(-8, -6);
  ctx.lineTo(-108 * scale, 22);
  ctx.lineTo(-96 * scale, 34);
  ctx.lineTo(-6, 14);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -6);
  ctx.lineTo(108 * scale, 22);
  ctx.lineTo(96 * scale, 34);
  ctx.lineTo(6, 14);
  ctx.closePath();
  ctx.fill();

  // Twin tail fins.
  ctx.fillStyle = PALETTE.jetBody;
  ctx.beginPath();
  ctx.moveTo(-16, -22);
  ctx.lineTo(-30, -58);
  ctx.lineTo(-18, -60);
  ctx.lineTo(-4, -24);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(16, -22);
  ctx.lineTo(30, -58);
  ctx.lineTo(18, -60);
  ctx.lineTo(4, -24);
  ctx.closePath();
  ctx.fill();

  // Fuselage, tapering to the tail.
  ctx.fillStyle = PALETTE.jetBody;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(16, -30, 13, 22);
  ctx.lineTo(-13, 22);
  ctx.quadraticCurveTo(-16, -30, 0, -64);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(7, -30, 6, 20);
  ctx.lineTo(-2, 20);
  ctx.quadraticCurveTo(-3, -30, 0, -64);
  ctx.fill();

  // Twin exhausts.
  ctx.fillStyle = '#1c2431';
  ctx.beginPath();
  ctx.arc(-6, 22, 5, 0, Math.PI * 2);
  ctx.arc(6, 22, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = s.throttle > 0.55 ? PALETTE.jetGlow : '#c96a2a';
  ctx.beginPath();
  ctx.arc(-6, 22, 2.5, 0, Math.PI * 2);
  ctx.arc(6, 22, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // The arrestor hook, hanging below the tail.
  ctx.strokeStyle = '#d7dee9';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(0, 40);
  ctx.stroke();
  ctx.fillStyle = '#d7dee9';
  ctx.beginPath();
  ctx.arc(0, 42, 3, 0, Math.PI * 2);
  ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  ctx.fillStyle = '#ff4b3e';
  ctx.beginPath();
  ctx.arc(-108 * scale, 24, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#39e75f';
  ctx.beginPath();
  ctx.arc(108 * scale, 24, 3, 0, Math.PI * 2);
  ctx.fill();
  if (Math.floor(s.time * 2) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -62, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** In cockpit view the jet is the nose and canopy frame at the screen's foot. */
function drawCockpitNose(ctx) {
  ctx.fillStyle = PALETTE.jetDark;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 150, H);
  ctx.quadraticCurveTo(W / 2 - 60, 560, W / 2, 540);
  ctx.quadraticCurveTo(W / 2 + 60, 560, W / 2 + 150, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 160, 200, 0.25)';
  ctx.beginPath();
  ctx.ellipse(W / 2, 560, 90, 18, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Canopy frame pillars: thin slivers at the screen's edges.
  ctx.fillStyle = '#0b0f16';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(64, 0);
  ctx.lineTo(44, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 64, 0);
  ctx.lineTo(W - 44, H);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

/** Rain streaks, slanted by the wind, across the whole frame. */
function drawRain(ctx, sim) {
  ctx.strokeStyle = 'rgba(170, 200, 230, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const drop of sim.state.rainDrops) {
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x + drop.length * 0.35, drop.y + drop.length);
  }
  ctx.stroke();
}

/** The AOA indexer: three lights — chevron up (fast), donut (on speed), chevron down (slow). */
function drawAoa(ctx, x, y, state) {
  const aoa = aoaState(state.airspeedKts);
  ctx.fillStyle = '#0a0e14';
  roundRect(ctx, x - 26, y - 52, 52, 104, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  // Fast: chevron pointing up.
  ctx.fillStyle = aoa === -1 ? PALETTE.meatballRed : '#3a2a28';
  ctx.beginPath();
  ctx.moveTo(x, y - 40);
  ctx.lineTo(x + 14, y - 22);
  ctx.lineTo(x - 14, y - 22);
  ctx.closePath();
  ctx.fill();
  // On speed: the donut.
  ctx.fillStyle = aoa === 0 ? PALETTE.meatballGreen : '#22301f';
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a0e14';
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Slow: chevron pointing down.
  ctx.fillStyle = aoa === 1 ? PALETTE.meatballAmber : '#33291a';
  ctx.beginPath();
  ctx.moveTo(x, y + 40);
  ctx.lineTo(x + 14, y + 22);
  ctx.lineTo(x - 14, y + 22);
  ctx.closePath();
  ctx.fill();
}

/** The meatball repeater on the panel: ball against the datum line. */
function drawBallRepeater(ctx, x, y, state) {
  const err = glideError(state.altitudeFt, Math.max(state.distanceNm, 0.05));
  ctx.fillStyle = '#0a0e14';
  roundRect(ctx, x - 30, y - 52, 60, 104, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.fillStyle = '#39e75f';
  ctx.fillRect(x - 24, y - 3, 10, 6);
  ctx.fillRect(x + 14, y - 3, 10, 6);
  const ballColor = Math.abs(err) > 0.35 ? PALETTE.meatballRed : PALETTE.meatballAmber;
  ctx.fillStyle = ballColor;
  ctx.beginPath();
  ctx.arc(x, clamp(y - err * 34, y - 44, y + 44), 8, 0, Math.PI * 2);
  ctx.fill();
}

/** A vertical gauge bar with a label and a digital readout. */
function drawBarGauge(ctx, x, y, w, h, fraction, color, label, readout) {
  ctx.fillStyle = '#0a0e14';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  const inner = h - 16;
  ctx.fillStyle = color;
  ctx.fillRect(x + 4, y + h - 8 - inner * clamp(fraction, 0, 1), w - 8, inner * clamp(fraction, 0, 1));
  text(ctx, label, x + w / 2, y - 12, 12, PALETTE.muted);
  text(ctx, readout, x + w / 2, y + h + 14, 13, PALETTE.text);
}

/** The lit instrument panel across the bottom of the screen. */
function drawPanel(ctx, sim, view) {
  const s = sim.state;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, PANEL_TOP, W, H - PANEL_TOP);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, PANEL_TOP, W, 2);
  const cy = PANEL_TOP + 74;

  // Airspeed, altitude, heading — the big three, digital and lit.
  leftText(ctx, 'AIRSPEED', 36, PANEL_TOP + 30, 12, PALETTE.muted);
  text(ctx, `${Math.round(s.airspeedKts)}`, 96, cy - 8, 40, PALETTE.text);
  text(ctx, 'KTS', 96, cy + 26, 12, PALETTE.muted);

  leftText(ctx, 'ALTITUDE', 190, PANEL_TOP + 30, 12, PALETTE.muted);
  text(ctx, `${Math.max(0, Math.round(s.altitudeFt))}`, 258, cy - 8, 40, PALETTE.text);
  text(ctx, 'FT', 258, cy + 26, 12, PALETTE.muted);

  leftText(ctx, 'HEADING', 344, PANEL_TOP + 30, 12, PALETTE.muted);
  const hdg = Math.round(270 + s.headingDeg);
  text(ctx, `${hdg}°`, 412, cy - 8, 40, PALETTE.text);
  text(ctx, 'DEG', 412, cy + 26, 12, PALETTE.muted);

  // Vertical speed and distance to the carrier.
  leftText(ctx, 'VERT SPEED', 500, PANEL_TOP + 30, 12, PALETTE.muted);
  const vs = Math.round(s.verticalFpm);
  text(ctx, `${vs > 0 ? '+' : ''}${vs}`, 566, cy - 8, 30, vs < -SINK_WARN_FPM ? PALETTE.bad : PALETTE.text);
  text(ctx, 'FPM', 566, cy + 26, 12, PALETTE.muted);

  leftText(ctx, 'DISTANCE', 648, PANEL_TOP + 30, 12, PALETTE.muted);
  text(ctx, `${s.distanceNm.toFixed(2)}`, 716, cy - 8, 30, PALETTE.text);
  text(ctx, 'NM', 716, cy + 26, 12, PALETTE.muted);

  // AOA indexer and the ball repeater.
  text(ctx, 'AOA', 800, PANEL_TOP + 30, 12, PALETTE.muted);
  drawAoa(ctx, 800, cy, s);
  text(ctx, 'BALL', 884, PANEL_TOP + 30, 12, PALETTE.muted);
  drawBallRepeater(ctx, 884, cy, s);

  // Throttle and fuel bars.
  drawBarGauge(ctx, 950, PANEL_TOP + 26, 34, 100, s.throttle, '#ff9a3c', 'THR', `${Math.round(s.throttle * 100)}%`);
  const fuelColor = s.fuel < FUEL_LOW ? PALETTE.bad : s.fuel < 30 ? PALETTE.warn : PALETTE.good;
  drawBarGauge(ctx, 1000, PANEL_TOP + 26, 34, 100, s.fuel / 100, fuelColor, 'FUEL', `${Math.round(s.fuel)}%`);

  // Attempts, score, view.
  leftText(ctx, `ATTEMPT ${s.attempt} / 3`, 1076, PANEL_TOP + 34, 13, PALETTE.text);
  leftText(ctx, `SCORE ${s.score}`, 1076, PANEL_TOP + 62, 13, PALETTE.text);
  leftText(ctx, `BEST ${Math.max(s.best, s.score)}`, 1076, PANEL_TOP + 90, 13, PALETTE.muted);
  leftText(ctx, view === 'cockpit' ? 'VIEW: COCKPIT [C]' : 'VIEW: CHASE [C]', 1076, PANEL_TOP + 118, 12, PALETTE.muted);

  // The LSO call, when one is live (it drops out instead of fading to a ghost).
  if (s.messageTimer > 0.4 && s.message) {
    const alpha = clamp(s.messageTimer, 0, 1);
    ctx.fillStyle = `rgba(10, 14, 20, ${0.85 * alpha})`;
    roundRect(ctx, W / 2 - 300, 96, 600, 44, 8);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 176, 46, ${alpha})`;
    ctx.stroke();
    text(ctx, s.message, W / 2, 119, 17, `rgba(255, 220, 140, ${alpha})`);
  }
}

const FUEL_LOW = 14;

/** The title screen: the storm, the carrier, the jet, and the brief. */
function drawTitle(ctx, sim) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.78)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'CARRIER STORM', W / 2, 150, 64, '#f2f6ff', 'system-ui, sans-serif', 800);
  text(ctx, 'NIGHT CARRIER LANDING', W / 2, 200, 22, PALETTE.meatballAmber, 'system-ui, sans-serif', 700);
  text(ctx, 'Three attempts. One pitching deck. Bring her aboard.', W / 2, 240, 18, PALETTE.text);
  const lines = [
    '↑ / ↓  pitch — hold the ball centred on the datum lights',
    '← / →  bank — walk the jet onto the centreline',
    'SHIFT / CTRL  throttle — on-speed is 135 kts, watch the AOA donut',
    'C  cockpit view      V  divert to the tanker      P  pause      M  mute',
    'Trap the 3-wire for the big score. A bolter costs fuel. A ramp strike ends the night.',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, 300 + i * 30, 16, '#c6d2e2'));
  const pulse = 0.65 + Math.sin(sim.state.time * 3) * 0.35;
  text(ctx, 'PRESS SPACE TO FLY', W / 2, 530, 24, `rgba(255, 210, 110, ${pulse})`, 'system-ui, sans-serif', 800);
  if (sim.state.best > 0) text(ctx, `BEST SCORE ${sim.state.best}`, W / 2, 560, 16, PALETTE.muted);
}

/** The debrief after one attempt: what happened, and the grade. */
function drawDebrief(ctx, sim) {
  const s = sim.state;
  ctx.fillStyle = 'rgba(3, 5, 10, 0.66)';
  ctx.fillRect(0, 0, W, H);
  const title =
    s.result === 'trap' ? 'TRAP!' : s.result === 'bolter' ? 'BOLTER' : s.result === 'waveoff' ? 'WAVE OFF' : 'LOST';
  const color = s.result === 'trap' ? PALETTE.good : s.result === 'bolter' ? PALETTE.warn : PALETTE.bad;
  text(ctx, title, W / 2, 180, 52, color, 'system-ui, sans-serif', 800);
  text(ctx, s.resultDetail, W / 2, 240, 19, PALETTE.text);
  text(ctx, `+${s.landingScore} POINTS`, W / 2, 292, 28, PALETTE.meatballAmber);
  text(ctx, `TOTAL ${s.score}  —  ATTEMPT ${s.attempt} OF 3`, W / 2, 330, 16, PALETTE.muted);
  if (s.fuel < 14 && s.attempt < 3) {
    text(ctx, 'FUEL IS LOW — press V on the next approach to divert, or risk one more pass.', W / 2, 372, 16, PALETTE.warn);
  }
  const pulse = 0.65 + Math.sin(s.time * 3) * 0.35;
  text(ctx, 'PRESS SPACE FOR THE NEXT ATTEMPT', W / 2, 440, 20, `rgba(255, 210, 110, ${pulse})`, 'system-ui, sans-serif', 700);
}

/** The final screen: the night's tally, landing by landing. */
function drawFinal(ctx, sim) {
  const s = sim.state;
  ctx.fillStyle = 'rgba(3, 5, 10, 0.72)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, s.diverted ? 'DIVERTED' : 'NIGHT COMPLETE', W / 2, 140, 48, '#f2f6ff', 'system-ui, sans-serif', 800);
  text(ctx, `FINAL SCORE  ${s.score}`, W / 2, 200, 30, PALETTE.meatballAmber);
  const traps = s.landings.filter((l) => l.result === 'trap').length;
  text(ctx, `${traps} TRAP${traps === 1 ? '' : 'S'}  ·  ${s.landings.length} ATTEMPT${s.landings.length === 1 ? '' : 'S'}`, W / 2, 240, 16, PALETTE.muted);
  s.landings.forEach((landing, i) => {
    const label =
      landing.result === 'trap'
        ? `Attempt ${landing.attempt}: TRAP ${landing.wire}-wire — ${landing.points} pts`
        : landing.result === 'bolter'
          ? `Attempt ${landing.attempt}: BOLTER — ${landing.points} pts`
          : landing.result === 'divert'
            ? `Attempt ${landing.attempt}: DIVERTED`
            : `Attempt ${landing.attempt}: LOST — 0 pts`;
    text(ctx, label, W / 2, 290 + i * 30, 17, landing.result === 'trap' ? PALETTE.good : PALETTE.text);
  });
  if (s.score > s.best) text(ctx, 'NEW BEST SCORE', W / 2, 290 + s.landings.length * 30 + 12, 18, PALETTE.good);
  const pulse = 0.65 + Math.sin(s.time * 3) * 0.35;
  text(ctx, 'PRESS SPACE TO FLY AGAIN', W / 2, 470, 20, `rgba(255, 210, 110, ${pulse})`, 'system-ui, sans-serif', 700);
}

/** A small pause veil. */
function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H / 2 - 10, 44, PALETTE.text, 'system-ui, sans-serif', 800);
  text(ctx, 'Press P to keep flying', W / 2, H / 2 + 34, 16, PALETTE.muted);
}

/**
 * Draw the whole frame for the current phase. `view` is 'chase' or
 * 'cockpit'; `paused` veils the scene but keeps the panel lit.
 */
export function render(ctx, sim, view, paused) {
  const s = sim.state;
  const flash = s.flash > 0 ? s.flash / 0.22 : 0;
  drawSky(ctx, sim, flash);
  drawSea(ctx, sim, flash);
  drawCarrier(ctx, sim, view);
  if (s.phase === PHASE_FLY || s.phase === PHASE_DEBRIEF) {
    if (view === 'chase') drawJet(ctx, sim, view);
    else drawCockpitNose(ctx);
  }
  drawRain(ctx, sim);
  if (s.phase === PHASE_FLY) {
    // A faint glideslope ladder at the screen edge, for the final mile.
    if (s.distanceNm < 0.6) {
      const err = glideError(s.altitudeFt, s.distanceNm);
      ctx.strokeStyle = 'rgba(232, 238, 247, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 300);
      ctx.lineTo(60, 420);
      ctx.stroke();
      ctx.fillStyle = '#39e75f';
      ctx.fillRect(52, 356, 16, 4);
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      ctx.arc(60, clamp(360 - err * 60, 306, 414), 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawPanel(ctx, sim, view);
  if (s.phase === PHASE_TITLE) drawTitle(ctx, sim);
  if (s.phase === PHASE_DEBRIEF) drawDebrief(ctx, sim);
  if (s.phase === PHASE_FINAL) drawFinal(ctx, sim);
  if (paused) drawPaused(ctx);
}
