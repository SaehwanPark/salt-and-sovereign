import {
  computeWindEfficiency,
  getDaysOfSupplies,
  getUsedCargo,
  getWindCompassLabel,
} from '../../core/index.ts';
import type { GameState, PortId, StaticGameData } from '../../core/index.ts';
import {
  AnchorIcon,
  CoinIcon,
  CrateIcon,
  DropIcon,
  HelpIcon,
  SaveIcon,
  ShipIcon,
  VolumeIcon,
  WheatIcon,
} from '../components/Icons.tsx';

interface VoyageHudProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly speedScale: 0 | 1 | 2;
  readonly muted: boolean;
  readonly highlightedPortId: PortId | null;
  readonly onSpeedChange: (scale: 0 | 1 | 2) => void;
  readonly onToggleMute: () => void;
  readonly onOpenSaveModal: () => void;
  readonly onOpenHelp: () => void;
  readonly onDockNearest: () => void;
  readonly onPlotPort: (portId: PortId) => void;
  readonly onReopenPort: () => void;
}

export function VoyageHud({
  state,
  data,
  speedScale,
  muted,
  highlightedPortId,
  onSpeedChange,
  onToggleMute,
  onOpenSaveModal,
  onOpenHelp,
  onDockNearest,
  onPlotPort,
  onReopenPort,
}: VoyageHudProps) {
  const shipDef = data.shipsById.get(state.ship.shipId);
  const usedCargo = getUsedCargo(state.ship.cargo, data);
  const maxCargo = shipDef?.maxCargo ?? 0;
  const hullPct = shipDef ? Math.round((state.ship.hull / shipDef.maxHull) * 100) : 100;
  const days = getDaysOfSupplies(state, data);
  const windLabel = getWindCompassLabel(state.wind.angleRad);
  const windEff = shipDef
    ? Math.round(computeWindEfficiency(state.ship.headingRad, state.wind, shipDef.windEfficiency) * 100)
    : 100;
  const canDockPort =
    state.status.kind === 'sailing' && state.status.canDockPortId
      ? data.portsById.get(state.status.canDockPortId)
      : null;
  const latestLog = state.recentLog[0];
  const worldW = data.geometry.worldWidth;
  const worldH = data.geometry.worldHeight;

  return (
    <>
      {/* Top telemetry bar */}
      <header className="fixed top-2.5 left-2.5 right-2.5 z-40 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="nautical-hud rounded-lg px-3.5 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pointer-events-auto">
          <div className="flex items-center gap-1.5 font-display text-[#e9c46a] font-bold tracking-wide">
            <span>DAY {state.day}</span>
          </div>

          <div className="h-3.5 w-px bg-[#c89f52]/30 hidden sm:block" />

          <div className="flex items-center gap-1.5 text-[#f7e7bf] tabular-nums">
            <CoinIcon className="w-3.5 h-3.5 text-[#e9c46a]" />
            <span className="font-bold text-sm text-[#ffe396]">
              {state.ducats.toLocaleString()}
            </span>
            <span className="text-[10px] text-[#c7d6e0]/75">두카트</span>
          </div>

          <div className="h-3.5 w-px bg-[#c89f52]/30 hidden md:block" />

          <div className="flex items-center gap-1.5 tabular-nums text-[#e6eef2]">
            <ShipIcon className="w-3.5 h-3.5 text-[#9bc6db]" />
            <span className="font-semibold">{shipDef?.name ?? state.ship.shipId}</span>
            <span className={`text-[11px] font-bold ${hullPct < 45 ? 'text-[#f29b8a]' : 'text-[#8fd9a8]'}`}>
              {hullPct}%
            </span>
          </div>

          <div className="flex items-center gap-1.5 tabular-nums text-[#e6eef2]">
            <CrateIcon className="w-3.5 h-3.5 text-[#d9b25f]" />
            <span>
              {usedCargo}/{maxCargo}
            </span>
          </div>

          <div className="flex items-center gap-1.5 tabular-nums">
            <WheatIcon className={`w-3.5 h-3.5 ${days.foodDays <= 5 ? 'text-[#f28482]' : 'text-[#e9c46a]'}`} />
            <span className={days.foodDays <= 5 ? 'text-[#f9b5b3] font-bold' : 'text-[#e6eef2]'}>
              {days.foodDays}일
            </span>
          </div>

          <div className="flex items-center gap-1.5 tabular-nums">
            <DropIcon className={`w-3.5 h-3.5 ${days.waterDays <= 5 ? 'text-[#f28482]' : 'text-[#6ec2dc]'}`} />
            <span className={days.waterDays <= 5 ? 'text-[#f9b5b3] font-bold' : 'text-[#e6eef2]'}>
              {days.waterDays}일
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 tabular-nums text-[#d3e0e8]">
            <span>선원 {state.ship.crew}</span>
            <span className="text-[#c89f52]/50">·</span>
            <span className={state.ship.morale < 40 ? 'text-[#f29b8a] font-bold' : ''}>
              사기 {Math.round(state.ship.morale)}%
            </span>
          </div>
        </div>

        {/* Right utility buttons */}
        <div className="nautical-hud rounded-lg px-2 py-1.5 flex items-center gap-1.5 pointer-events-auto">
          {state.status.kind === 'docked' && (
            <button
              type="button"
              onClick={onReopenPort}
              className="navy-btn px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <AnchorIcon className="w-3.5 h-3.5" />
              항구창
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSaveModal}
            className="navy-btn px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
            title="저장 / 불러오기"
          >
            <SaveIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">저장</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="navy-btn p-1.5 rounded cursor-pointer"
            title={muted ? '소리 켜기 (M)' : '음소거 (M)'}
            aria-label="소리 전환"
          >
            <VolumeIcon muted={muted} className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            className="navy-btn p-1.5 rounded cursor-pointer"
            title="조작 도움말 · 크레딧 (?)"
            aria-label="도움말"
          >
            <HelpIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Center-bottom dock prompt when sailing within a harbor's docking radius */}
      {canDockPort && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={onDockNearest}
            className="brass-btn px-5 py-2.5 rounded-full text-sm font-bold cursor-pointer inline-flex items-center gap-2 shadow-xl animate-pulse"
          >
            <AnchorIcon className="w-4 h-4" />
            {canDockPort.name} 입항하기 <span className="text-[11px] opacity-75">[Space]</span>
          </button>
        </div>
      )}

      {/* Bottom-left wind compass & speed controls */}
      {state.status.kind === 'sailing' && (
        <div className="fixed bottom-11 left-2.5 z-20 nautical-hud rounded-lg p-2.5 flex items-center gap-3 pointer-events-auto">
          <div className="relative w-12 h-12 rounded-full border border-[#c89f52]/65 bg-[#091826] flex items-center justify-center shrink-0">
            <span className="absolute top-0.5 text-[8px] font-display text-[#e9c46a]/80">N</span>
            <span className="absolute bottom-0.5 text-[8px] font-display text-[#9db6c6]/50">S</span>
            <span className="absolute left-1 text-[8px] font-display text-[#9db6c6]/50">W</span>
            <span className="absolute right-1 text-[8px] font-display text-[#9db6c6]/50">E</span>
            <svg
              className="w-7 h-7 transition-transform duration-300"
              viewBox="0 0 24 24"
              style={{ transform: `rotate(${(state.wind.angleRad * 180) / Math.PI + 90}deg)` }}
            >
              <polygon points="12,3 16,13 12,10.5 8,13" fill="#e9c46a" />
              <line x1="12" y1="10.5" x2="12" y2="21" stroke="#85a6ba" strokeWidth="2" />
            </svg>
          </div>
          <div className="text-xs">
            <div className="font-bold text-[#f3e6c8]">
              {windLabel} <span className="text-[10px] font-normal text-[#9bc6db]">({Math.round(state.wind.strength * 10)}노트)</span>
            </div>
            <div className={`text-[11px] tabular-nums ${windEff >= 105 ? 'text-[#8fd9a8]' : windEff < 75 ? 'text-[#f29b8a]' : 'text-[#d3e0e8]'}`}>
              돛 효율 {windEff}%
            </div>
            <div className="flex items-center gap-1 mt-1.5">
              {([0, 1, 2] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSpeedChange(s)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    speedScale === s
                      ? 'bg-[#e9c46a] text-[#1c1308]'
                      : 'bg-[#1a344c] text-[#c7d6e0] hover:bg-[#234766]'
                  }`}
                >
                  {s === 0 ? '정지' : `${s}x`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom-right interactive Mediterranean minimap */}
      {state.status.kind === 'sailing' && (
        <div className="fixed bottom-11 right-2.5 z-20 nautical-hud rounded-lg p-1.5 hidden sm:block pointer-events-auto">
          <div className="relative w-44 h-[88px] rounded overflow-hidden bg-[#0e2d45] border border-[#c89f52]/35">
            <svg viewBox={`0 0 ${worldW} ${worldH}`} className="w-full h-full block">
              {data.geometry.landPolygons.map((poly) => (
                <polygon
                  key={poly.name}
                  points={poly.points.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="#b59e72"
                  stroke="#5c4628"
                  strokeWidth="8"
                />
              ))}
              {data.ports.map((port) => {
                const isHl = highlightedPortId === port.id;
                return (
                  <g
                    key={port.id}
                    className="cursor-pointer"
                    onClick={() => onPlotPort(port.id)}
                  >
                    <title>{port.name} — 클릭하여 침로 설정</title>
                    <circle
                      cx={port.x}
                      cy={port.y}
                      r={isHl ? 42 : 24}
                      fill={isHl ? '#ffd166' : '#e9c46a'}
                      fillOpacity={isHl ? 1 : 0.85}
                      stroke="#0b1c2c"
                      strokeWidth="10"
                    />
                  </g>
                );
              })}
              {/* Player position beacon */}
              <circle
                cx={state.ship.x}
                cy={state.ship.y}
                r="34"
                fill="#ff5c5c"
                stroke="#fff7e6"
                strokeWidth="14"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Bottom single-line voyage ticker */}
      <footer className="fixed bottom-0 left-0 right-0 z-20 h-8 bg-[#081521]/92 border-t border-[#c89f52]/35 px-3 flex items-center justify-between text-[11px] text-[#e2d4b5] pointer-events-none">
        <div className="truncate">
          {latestLog ? (
            <>
              <span className="text-[#c89f52] font-display mr-2">[{latestLog.day}일차]</span>
              <span
                className={
                  latestLog.tone === 'gold'
                    ? 'text-[#ffe08a] font-semibold'
                    : latestLog.tone === 'warning'
                      ? 'text-[#f6a59e] font-semibold'
                      : ''
                }
              >
                {latestLog.text}
              </span>
            </>
          ) : (
            <span>지중해 항로를 자유롭게 개척하세요.</span>
          )}
        </div>
        <div className="hidden md:flex items-center gap-3 text-[10px] text-[#9eb6c7] shrink-0 ml-4">
          <span>WASD/방향키 또는 바다 클릭: 항해</span>
          <span>·</span>
          <span>휠: 확대/축소</span>
          <span>·</span>
          <span>Space: 입항</span>
        </div>
      </footer>
    </>
  );
}
