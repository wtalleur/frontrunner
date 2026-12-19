import { useMemo } from "react";
import type { Overlay } from "./demo";

/** A stylized neighborhood map: blocks of homes, a signal overlay and scored pins. */

const W = 720;
const H = 560;
const COLS = 18;
const ROWS = 12;
/** Points below the top score for the second pin onward. */
const SCORE_STEPS = [0, 3, 5, 8, 11];

interface House {
  i: number;
  x: number;
  y: number;
  block: string;
}

const PARK = "4-1";
const AGE_BLOCKS = new Set(["1-1", "2-1", "2-2", "3-3", "0-4", "1-4"]);

const HOUSES: House[] = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const block = `${Math.floor(c / 3)}-${Math.floor(r / 2)}`;
    if (block === PARK) continue;
    HOUSES.push({
      i: r * COLS + c,
      x: 10 + c * 38 + Math.floor(c / 3) * 16,
      y: 6 + r * 42 + Math.floor(r / 2) * 18,
      block,
    });
  }
}

const BLOCKS: { key: string; x: number; y: number }[] = [];
for (let br = 0; br < ROWS / 2; br++) {
  for (let bc = 0; bc < COLS / 3; bc++) {
    BLOCKS.push({ key: `${bc}-${br}`, x: 4 + bc * 130, y: br * 102 });
  }
}

/** Deterministic pseudo-random number in 0..1 so the map looks the same on every render. */
function rand(i: number, seed: number): number {
  const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

const bandCenter = (y: number) => 250 + (y - 280) * 0.45;
const BAND_HALF = 125;

function matches(h: House, overlay: Overlay): boolean {
  switch (overlay) {
    case "storm":
      return Math.abs(h.x + 14 - bandCenter(h.y + 12)) < BAND_HALF - 12 && rand(h.i, 1) < 0.58;
    case "solar":
      return rand(h.i, 2) < 0.24;
    case "lots":
      return rand(h.i, 3) < 0.12;
    case "age":
      return AGE_BLOCKS.has(h.block) && rand(h.i, 4) < 0.8;
  }
}

const TILT = (-9 * Math.PI) / 180;
const ZOOM = 1.18;

/** Where a point on the tilted map lands in the picture. */
function onScreen(x: number, y: number): [number, number] {
  const dx = (x - W / 2) * ZOOM;
  const dy = (y - H / 2) * ZOOM;
  return [
    W / 2 + dx * Math.cos(TILT) - dy * Math.sin(TILT),
    H / 2 + dx * Math.sin(TILT) + dy * Math.cos(TILT),
  ];
}

/** Pins stay clear of the cards laid over the map's top-left and bottom-right corners. */
function isClear(h: House): boolean {
  const [x, y] = onScreen(h.x + 14, h.y + 12);
  if (x < 50 || x > 670 || y < 80 || y > 510) return false;
  if (x < 350 && y < 190) return false;
  return !(x > 270 && y > 180);
}

function pickPins(matched: House[]): House[] {
  const clear = matched.filter(isClear).sort((a, b) => rand(a.i, 9) - rand(b.i, 9));
  const pins: House[] = [];
  for (const h of clear) {
    if (pins.every((p) => Math.hypot(p.x - h.x, p.y - h.y) > 95)) pins.push(h);
    if (pins.length === SCORE_STEPS.length) break;
  }
  return pins;
}

export function SignalScene({ overlay, topScore }: { overlay: Overlay; topScore: number }) {
  const { matched, pins } = useMemo(() => {
    const matched = HOUSES.filter((h) => matches(h, overlay));
    return { matched: new Set(matched.map((h) => h.i)), pins: pickPins(matched) };
  }, [overlay]);

  const top = -80;
  const bottom = H + 80;
  const band = [
    [bandCenter(top) - BAND_HALF, top],
    [bandCenter(top) + BAND_HALF, top],
    [bandCenter(bottom) + BAND_HALF, bottom],
    [bandCenter(bottom) - BAND_HALF, bottom],
  ]
    .map((p) => p.join(","))
    .join(" ");
  const core = [
    [bandCenter(top) - 48, top],
    [bandCenter(top) + 48, top],
    [bandCenter(bottom) + 48, bottom],
    [bandCenter(bottom) - 48, bottom],
  ]
    .map((p) => p.join(","))
    .join(" ");

  return (
    <svg
      className="scene"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Example map of a neighborhood with matching homes highlighted"
    >
      <defs>
        <linearGradient id="scene-band" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f5c542" stopOpacity="0.02" />
          <stop offset="0.5" stopColor="#f5c542" stopOpacity="0.2" />
          <stop offset="1" stopColor="#f5c542" stopOpacity="0.02" />
        </linearGradient>
        <radialGradient id="scene-vignette" cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.55" stopColor="#081812" stopOpacity="0" />
          <stop offset="1" stopColor="#081812" stopOpacity="0.9" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="#0a1c15" />
      <g
        transform={`translate(${W / 2} ${H / 2}) rotate(-9) scale(${ZOOM}) translate(${-W / 2} ${-H / 2})`}
      >
        {BLOCKS.map((b) => (
          <rect
            key={b.key}
            x={b.x}
            y={b.y}
            width={116}
            height={78}
            rx={6}
            className={b.key === PARK ? "scene-park" : "scene-block"}
          />
        ))}
        <g className={`scene-storm${overlay === "storm" ? " on" : ""}`}>
          <polygon points={band} fill="url(#scene-band)" />
          <polygon points={core} fill="#f5c542" opacity="0.07" />
          <polygon points={band} className="scene-band-edge" />
        </g>
        {HOUSES.map((h) => (
          <rect
            key={h.i}
            x={h.x}
            y={h.y}
            width={28}
            height={24}
            rx={3.5}
            className={matched.has(h.i) ? "scene-house hit" : "scene-house"}
          />
        ))}
        {pins.map((h, n) => (
          <g key={`${overlay}-${h.i}`} transform={`translate(${h.x + 14} ${h.y + 12}) rotate(9)`}>
            <g className="scene-pin" style={{ animationDelay: `${120 + n * 90}ms` }}>
              {n === 0 && <circle r={26} className="scene-pulse" />}
              <circle r={n === 0 ? 5 : 4} fill="#fff" />
              <path d="M0 -6 V -16" stroke="#fff" strokeWidth={1.5} />
              <rect
                x={-19}
                y={-38}
                width={38}
                height={22}
                rx={11}
                fill={n === 0 ? "#f5c542" : "#fff"}
              />
              <text x={0} y={-22.5} textAnchor="middle" className="scene-score">
                {topScore - SCORE_STEPS[n]!}
              </text>
            </g>
          </g>
        ))}
      </g>
      <rect width={W} height={H} fill="url(#scene-vignette)" />
    </svg>
  );
}
