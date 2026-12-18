import type { NpcFleetKind, ShipId, StaticGameData } from '../core/index.ts';

function tracePolygon(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < points.length; i++) {
    const pt = points[i];
    if (pt) ctx.lineTo(pt[0], pt[1]);
  }
  ctx.closePath();
}

function drawCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(218, 184, 112, 0.28)';
  ctx.fillStyle = 'rgba(218, 184, 112, 0.16)';
  ctx.lineWidth = 1.2;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point nautical star
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const isCardinal = i % 2 === 0;
    const len = isCardinal ? radius * 1.15 : radius * 0.72;
    const width = isCardinal ? radius * 0.14 : radius * 0.09;
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(width, 0);
    ctx.lineTo(0, width * 0.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(229, 197, 128, 0.32)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(-width, 0);
    ctx.lineTo(0, width * 0.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(130, 102, 54, 0.28)';
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(232, 206, 146, 0.55)';
  ctx.font = '700 12px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -radius - 16);
  ctx.fillText('S', 0, radius + 16);
  ctx.fillText('E', radius + 16, 0);
  ctx.fillText('W', -radius - 16, 0);
  ctx.restore();
}

/**
 * Generates an aged-cartography Mediterranean sea & coastline texture from worldGeometry.json.
 * Uses the exact same polygons as ship collision physics so visuals and hitboxes stay aligned.
 */
export function buildMediterraneanMapCanvas(data: StaticGameData): HTMLCanvasElement {
  const { worldWidth, worldHeight, landPolygons } = data.geometry;
  const canvas = document.createElement('canvas');
  canvas.width = worldWidth;
  canvas.height = worldHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. Deep Mediterranean base gradient
  const seaGrad = ctx.createLinearGradient(0, 0, worldWidth, worldHeight);
  seaGrad.addColorStop(0, '#0f304a');
  seaGrad.addColorStop(0.42, '#134263');
  seaGrad.addColorStop(0.75, '#123b58');
  seaGrad.addColorStop(1, '#0e2d45');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, worldWidth, worldHeight);

  // Subtle nautical wave striations
  ctx.strokeStyle = 'rgba(148, 204, 224, 0.05)';
  ctx.lineWidth = 1;
  for (let y = 18; y < worldHeight; y += 26) {
    ctx.beginPath();
    for (let x = 0; x <= worldWidth; x += 48) {
      const waveY = y + Math.sin(x * 0.025 + y * 0.13) * 3.5;
      if (x === 0) ctx.moveTo(x, waveY);
      else ctx.lineTo(x, waveY);
    }
    ctx.stroke();
  }

  // 2. Cartographic rhumb lines & subtle graticule
  ctx.strokeStyle = 'rgba(218, 190, 128, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 160; x < worldWidth; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, worldHeight);
    ctx.stroke();
  }
  for (let y = 120; y < worldHeight; y += 120) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(worldWidth, y);
    ctx.stroke();
  }

  // Decorative diagonal rhumb lines from twin compass centers (South Atlantic & Indian Ocean)
  const roseX = 1975;
  const roseY = 1320;
  ctx.strokeStyle = 'rgba(218, 190, 128, 0.05)';
  const diagSpan = Math.hypot(worldWidth, worldHeight);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(roseX, roseY);
    ctx.lineTo(roseX + Math.cos(a) * diagSpan, roseY + Math.sin(a) * diagSpan);
    ctx.stroke();
  }

  // Subtle Equator & Tropic of Cancer cartographic dashed lines
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(233, 196, 106, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 1140);
  ctx.lineTo(worldWidth, 1140);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(218, 190, 128, 0.1)';
  ctx.beginPath();
  ctx.moveTo(0, 740);
  ctx.lineTo(worldWidth, 740);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(233, 196, 106, 0.28)';
  ctx.font = '600 10px Cinzel, serif';
  ctx.fillText('EQUATOR', 610, 1134);
  ctx.fillText('TROPIC OF CANCER', 505, 734);
  ctx.restore();

  drawCompassRose(ctx, roseX, roseY, 68);
  drawCompassRose(ctx, 515, 515, 48);

  // Sea & land labels loaded from data/regions.json so new regions render cleanly without code edits.
  ctx.save();
  ctx.textAlign = 'center';
  for (const region of data.regions) {
    for (const lbl of region.mapLabels) {
      const size = lbl.size ?? (lbl.kind === 'sea' ? 13 : 16);
      if (lbl.kind === 'sea') {
        ctx.font =
          size >= 18 ? `600 italic ${size}px "Cinzel", serif` : `600 ${size}px "Cinzel", serif`;
        ctx.fillStyle = size >= 18 ? 'rgba(202, 224, 232, 0.16)' : 'rgba(202, 224, 232, 0.16)';
      } else {
        ctx.font = `700 ${size}px Georgia, "Times New Roman", serif`;
        ctx.fillStyle = 'rgba(84, 62, 34, 0.48)';
      }
      ctx.fillText(lbl.text, lbl.x, lbl.y);
    }
  }
  ctx.restore();

  // 3. Multi-layered coastal shallow water halo (turquoise shelf)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const shelfLayers: readonly { width: number; color: string }[] = [
    { width: 42, color: 'rgba(38, 122, 148, 0.28)' },
    { width: 22, color: 'rgba(54, 152, 168, 0.34)' },
    { width: 9, color: 'rgba(96, 184, 186, 0.46)' },
  ];
  for (const layer of shelfLayers) {
    ctx.strokeStyle = layer.color;
    ctx.lineWidth = layer.width;
    for (const poly of landPolygons) {
      tracePolygon(ctx, poly.points);
      ctx.stroke();
    }
  }

  // 4. Aged parchment landmasses with subtle shadow
  ctx.save();
  for (const poly of landPolygons) {
    tracePolygon(ctx, poly.points);
    const landGrad = ctx.createLinearGradient(0, 0, 0, worldHeight);
    landGrad.addColorStop(0, '#c8b38a');
    landGrad.addColorStop(0.5, '#d5c196');
    landGrad.addColorStop(1, '#c4a977');
    ctx.fillStyle = landGrad;
    ctx.fill();
  }
  ctx.restore();

  // 5. Fine cartographic parchment texture & subtle cross-hatch relief inside land polygons
  ctx.save();
  ctx.beginPath();
  for (const poly of landPolygons) {
    const first = poly.points[0];
    if (!first) continue;
    ctx.moveTo(first[0], first[1]);
    for (let i = 1; i < poly.points.length; i++) {
      const pt = poly.points[i];
      if (pt) ctx.lineTo(pt[0], pt[1]);
    }
    ctx.closePath();
  }
  ctx.clip();

  // Delicate diagonal paper-engraving texture
  ctx.strokeStyle = 'rgba(110, 82, 44, 0.045)';
  ctx.lineWidth = 1;
  for (let d = -worldHeight; d < worldWidth + worldHeight; d += 18) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + worldHeight * 0.45, worldHeight);
    ctx.stroke();
  }

  // Fine subtle parchment stipple grain (deterministic pseudo-random)
  for (let i = 0; i < 1600; i++) {
    const gx = (i * 389 + (i % 13) * 47) % worldWidth;
    const gy = (i * 211 + Math.floor(i / 29) * 73) % worldHeight;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 68, 34, 0.075)' : 'rgba(255, 248, 224, 0.07)';
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.restore();

  // 6. Crisp inked coastline borders with soft inner warmth
  for (const poly of landPolygons) {
    tracePolygon(ctx, poly.points);
    ctx.strokeStyle = 'rgba(92, 68, 34, 0.25)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#5c4628';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 226, 186, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // 7. Dashed maritime shipping lanes from waypoints.json
  const nodesById = new Map(data.waypoints.nodes.map((n) => [n.id, n]));
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 206, 140, 0.25)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 7]);
  for (const edge of data.waypoints.edges) {
    const a = nodesById.get(edge.from);
    const b = nodesById.get(edge.to);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();

  return canvas;
}

/**
 * Generates a crisp top-down ship sprite oriented pointing East (angle = 0).
 * Visual sail count and hull beam scale with ship tier while maintaining unified styling.
 */
export function buildShipSpriteCanvas(shipId: ShipId): HTMLCanvasElement {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = size / 2;
  const cy = size / 2;
  const tierMap: Readonly<Record<string, { hullLen: number; hullWidth: number; masts: number; sailColor: string }>> = {
    caravel: { hullLen: 26, hullWidth: 11, masts: 2, sailColor: '#f6ebd4' },
    cog: { hullLen: 28, hullWidth: 14, masts: 1, sailColor: '#efe1c2' },
    brigantine: { hullLen: 32, hullWidth: 12, masts: 2, sailColor: '#fbf3e0' },
    carrack: { hullLen: 34, hullWidth: 16, masts: 3, sailColor: '#f4e6ca' },
    galleon: { hullLen: 38, hullWidth: 18, masts: 3, sailColor: '#fff5df' },
  };
  const cfg = tierMap[shipId] ?? tierMap.caravel!;

  ctx.save();
  ctx.translate(cx, cy);

  // Soft water drop shadow
  ctx.fillStyle = 'rgba(7, 22, 36, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, cfg.hullLen * 0.56, cfg.hullWidth * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bowsprit pointing East
  ctx.strokeStyle = '#4e331c';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cfg.hullLen * 0.36, 0);
  ctx.lineTo(cfg.hullLen * 0.62, 0);
  ctx.stroke();

  // Wooden hull silhouette
  const hl = cfg.hullLen * 0.5;
  const hw = cfg.hullWidth * 0.5;
  ctx.beginPath();
  ctx.moveTo(hl, 0);
  ctx.quadraticCurveTo(hl * 0.45, hw, -hl * 0.72, hw * 0.78);
  ctx.lineTo(-hl, hw * 0.45);
  ctx.lineTo(-hl, -hw * 0.45);
  ctx.lineTo(-hl * 0.72, -hw * 0.78);
  ctx.quadraticCurveTo(hl * 0.45, -hw, hl, 0);
  ctx.closePath();

  const hullGrad = ctx.createLinearGradient(0, -hw, 0, hw);
  hullGrad.addColorStop(0, '#8d5b34');
  hullGrad.addColorStop(0.5, '#6d4423');
  hullGrad.addColorStop(1, '#4f2f17');
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.strokeStyle = '#2d1a0b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner planked deck highlight
  ctx.beginPath();
  ctx.ellipse(-1, 0, hl * 0.68, hw * 0.52, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(182, 134, 82, 0.52)';
  ctx.fill();

  // Billowing sails (oriented perpendicular to heading, curving forward toward East)
  const mastOffsets =
    cfg.masts === 1 ? [0] : cfg.masts === 2 ? [-5, 5] : [-8, 0, 8];
  for (let i = 0; i < mastOffsets.length; i++) {
    const mx = mastOffsets[i] ?? 0;
    const span = hw * (i === 1 || cfg.masts === 1 ? 1.55 : 1.25);

    ctx.fillStyle = cfg.sailColor;
    ctx.strokeStyle = '#8b7355';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx - 1, -span);
    ctx.quadraticCurveTo(mx + 6.5, 0, mx - 1, span);
    ctx.quadraticCurveTo(mx + 2, 0, mx - 1, -span);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mast pin
    ctx.fillStyle = '#3b2412';
    ctx.beginPath();
    ctx.arc(mx, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crimson pennant at stern
  ctx.fillStyle = '#b9382c';
  ctx.beginPath();
  ctx.moveTo(-hl * 0.72, 0);
  ctx.lineTo(-hl * 1.15, -3);
  ctx.lineTo(-hl * 1.05, 0);
  ctx.lineTo(-hl * 1.15, 3);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * Generates unified top-down NPC fleet sprites (merchant, pirate, named pirate boss).
 */
export function buildNpcShipSpriteCanvas(kind: NpcFleetKind): HTMLCanvasElement {
  const size = 44;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette: Readonly<
    Record<NpcFleetKind, { hull: string; trim: string; sail: string; pennant: string; hl: number; hw: number; masts: number }>
  > = {
    merchant: { hull: '#5e4326', trim: '#2b7a78', sail: '#e6f2ef', pennant: '#3aa8a4', hl: 13, hw: 6, masts: 2 },
    navy: { hull: '#2e3a4a', trim: '#c7a24a', sail: '#dde7f2', pennant: '#3b82f6', hl: 15, hw: 6.5, masts: 3 },
    privateer: { hull: '#4a2c22', trim: '#d4a23c', sail: '#f0e2c8', pennant: '#d97706', hl: 14, hw: 6, masts: 2 },
    pirate: { hull: '#2b211e', trim: '#8a2323', sail: '#333138', pennant: '#d64545', hl: 13, hw: 5.5, masts: 2 },
    named_pirate: { hull: '#1f1716', trim: '#d4a23c', sail: '#7a1c1c', pennant: '#f4c95d', hl: 16, hw: 6.8, masts: 3 },
    rival: { hull: '#261a38', trim: '#e9c46a', sail: '#e6ddf5', pennant: '#c084fc', hl: 16, hw: 6.8, masts: 3 },
  };
  const cfg = palette[kind];

  ctx.save();
  ctx.translate(size / 2, size / 2);

  // Subtle drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(2, 3, cfg.hl, cfg.hw, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hull
  ctx.fillStyle = cfg.hull;
  ctx.strokeStyle = cfg.trim;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cfg.hl + 2, 0);
  ctx.quadraticCurveTo(cfg.hl * 0.4, cfg.hw, -cfg.hl * 0.78, cfg.hw * 0.85);
  ctx.lineTo(-cfg.hl, cfg.hw * 0.45);
  ctx.lineTo(-cfg.hl, -cfg.hw * 0.45);
  ctx.lineTo(-cfg.hl * 0.78, -cfg.hw * 0.85);
  ctx.quadraticCurveTo(cfg.hl * 0.4, -cfg.hw, cfg.hl + 2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sails
  const positions = cfg.masts === 3 ? [-6, 1, 7.5] : [-3.5, 4.5];
  for (let i = 0; i < positions.length; i++) {
    const mx = positions[i]!;
    const span = cfg.hw * (i === 1 ? 1.48 : 1.2);
    ctx.fillStyle = cfg.sail;
    ctx.strokeStyle = kind === 'named_pirate' || kind === 'rival' ? '#e9c46a' : '#241c14';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(mx - 1, -span);
    ctx.quadraticCurveTo(mx + 6, 0, mx - 1, span);
    ctx.quadraticCurveTo(mx + 2, 0, mx - 1, -span);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Pennant
  ctx.fillStyle = cfg.pennant;
  ctx.beginPath();
  ctx.moveTo(-cfg.hl * 0.7, 0);
  ctx.lineTo(-cfg.hl * 1.15, -3);
  ctx.lineTo(-cfg.hl * 1.0, 0);
  ctx.lineTo(-cfg.hl * 1.15, 3);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  return canvas;
}
