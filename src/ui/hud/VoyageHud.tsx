import type { MouseEvent } from 'react';
import {
  computeOfficerBonuses,
  computeWindEfficiency,
  getActiveBlockadeForPort,
  getDaysOfSupplies,
  getEffectiveShipStats,
  getSeasonInfo,
  getUsedCargo,
  getVisibleNpcFleets,
  getWindCompassLabel,
  isEventActiveOnDay,
} from '../../core/index.ts';
import type { GameState, PortId, SpeedScale, StaticGameData } from '../../core/index.ts';
import type { ActiveRouteSnapshot } from '../../game/WorldMapScene.ts';
import {
  AnchorIcon,
  CoinIcon,
  CompassIcon,
  CrateIcon,
  CrownIcon,
  DropIcon,
  FlagIcon,
  HelpIcon,
  SaveIcon,
  ShipIcon,
  VolumeIcon,
  WheatIcon,
} from '../components/Icons.tsx';

interface VoyageHudProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly speedScale: SpeedScale;
  readonly muted: boolean;
  readonly highlightedPortId: PortId | null;
  readonly activeRoute: ActiveRouteSnapshot | null;
  readonly cameraFollowing: boolean;
  readonly onSpeedChange: (scale: SpeedScale) => void;
  readonly onToggleMute: () => void;
  readonly onOpenDiplomacy: () => void;
  readonly onOpenSaveModal: () => void;
  readonly onOpenHelp: () => void;
  readonly onDockNearest: () => void;
  readonly onPlotPort: (portId: PortId) => void;
  readonly onPlotSeaPoint: (worldX: number, worldY: number) => void;
  readonly onClearRoute: () => void;
  readonly onFocusShip: () => void;
  readonly onAdjustZoom: (delta: number) => void;
  readonly onReopenPort: () => void;
}

export function VoyageHud({
  state,
  data,
  speedScale,
  muted,
  highlightedPortId,
  activeRoute,
  cameraFollowing,
  onSpeedChange,
  onToggleMute,
  onOpenDiplomacy,
  onOpenSaveModal,
  onOpenHelp,
  onDockNearest,
  onPlotPort,
  onPlotSeaPoint,
  onClearRoute,
  onFocusShip,
  onAdjustZoom,
  onReopenPort,
}: VoyageHudProps) {
  const shipDef = data.shipsById.get(state.ship.shipId);
  const usedCargo = getUsedCargo(state.ship.cargo, data);
  const maxCargo = shipDef ? getEffectiveShipStats(shipDef, state.ship.cabins).maxCargo : 0;
  const hullPct = shipDef ? Math.round((state.ship.hull / shipDef.maxHull) * 100) : 100;
  const days = getDaysOfSupplies(state, data);
  const season = getSeasonInfo(state.day);
  const officerBonus = computeOfficerBonuses(state.hiredOfficerIds, data);
  const effectiveWindEff = shipDef
    ? shipDef.windEfficiency * (1 + officerBonus.windEffPct / 100)
    : 1;
  const windLabel = getWindCompassLabel(state.wind.angleRad);
  const windEff = shipDef
    ? Math.round(computeWindEfficiency(state.ship.headingRad, state.wind, effectiveWindEff) * 100)
    : 100;
  const activeEvents = state.worldEvents.filter((ev) => isEventActiveOnDay(ev, state.day));
  const tickerEvent =
    activeEvents.length > 0
      ? activeEvents[Math.floor(state.day / 2) % activeEvents.length]
      : null;
  const canDockPort =
    state.status.kind === 'sailing' && state.status.canDockPortId
      ? data.portsById.get(state.status.canDockPortId)
      : null;
  const latestLog = state.recentLog[0];
  const worldW = data.geometry.worldWidth;
  const worldH = data.geometry.worldHeight;

  const handleMinimapClick = (e: MouseEvent<SVGSVGElement>) => {
    if (state.status.kind !== 'sailing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const worldX = ((e.clientX - rect.left) / rect.width) * worldW;
    const worldY = ((e.clientY - rect.top) / rect.height) * worldH;
    onPlotSeaPoint(worldX, worldY);
  };

  const routePolyline =
    activeRoute && activeRoute.points.length > 0
      ? [
          `${state.ship.x},${state.ship.y}`,
          ...activeRoute.points.map((pt) => `${pt.x},${pt.y}`),
        ].join(' ')
      : null;
  const routeDest =
    activeRoute && activeRoute.points.length > 0
      ? activeRoute.points[activeRoute.points.length - 1]
      : null;

  return (
    <>
      {/* Top telemetry bar */}
      <header className="fixed top-2.5 left-2.5 right-2.5 z-40 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="nautical-hud rounded-lg px-3.5 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pointer-events-auto">
          <div className="flex items-center gap-1.5 font-display text-[#e9c46a] font-bold tracking-wide">
            <span>DAY {state.day}</span>
            <span className="font-sans text-[10px] px-1.5 py-0.5 rounded bg-[#c89f52]/20 text-[#ffe396] border border-[#c89f52]/40">
              {season.name}
            </span>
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

          {state.diplomacy.falseFlagFactionId && (
            <span className="px-1.5 py-0.5 rounded bg-[#b45309]/40 border border-[#f6ad55]/60 text-[#ffe6c4] text-[10px] font-bold inline-flex items-center gap-1">
              <FlagIcon className="w-3 h-3" />
              위장: {data.factionsById.get(state.diplomacy.falseFlagFactionId)?.shortName}
            </span>
          )}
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
            onClick={onOpenDiplomacy}
            className="navy-btn px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
            title="외교 현황판 · 위장 깃발"
          >
            <CrownIcon className="w-3.5 h-3.5 text-[#e9c46a]" />
            <span className="hidden sm:inline">외교</span>
          </button>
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

      {/* Active auto-navigation route pill */}
      {state.status.kind === 'sailing' && activeRoute && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <div className="nautical-hud rounded-full px-3.5 py-1.5 flex items-center gap-2.5 text-xs shadow-lg">
            <CompassIcon className="w-3.5 h-3.5 text-[#e9c46a] shrink-0" />
            <span className="font-bold text-[#f7ecd3] whitespace-nowrap">
              {activeRoute.targetPortName ? `${activeRoute.targetPortName} 자동 항해` : '지정 해역 이동'}
            </span>
            <span className="text-[11px] text-[#9bc6db] tabular-nums whitespace-nowrap">
              {Math.max(1, Math.round(activeRoute.remainingDistance * 0.6))}해리
            </span>
            <button
              type="button"
              onClick={onClearRoute}
              className="ml-0.5 px-2 py-0.5 rounded-full bg-[#3d1f1f]/90 hover:bg-[#5c2a2a] text-[#ffcac4] border border-[#e06c64]/50 text-[10px] font-bold cursor-pointer"
              title="항로 취소"
            >
              취소 ×
            </button>
          </div>
        </div>
      )}

      {/* Center-bottom dock prompt when sailing within a harbor's docking radius */}
      {canDockPort && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={onDockNearest}
            className="brass-btn px-5 py-2.5 rounded-full text-sm font-bold cursor-pointer inline-flex items-center gap-2 shadow-xl animate-pulse"
          >
            <AnchorIcon className="w-4 h-4" />
            {canDockPort.name} 입항하기 <span className="text-[11px] opacity-75">[클릭]</span>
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
              {([0, 1, 2, 4] as const).map((s) => (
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

      {/* Bottom-right interactive Mediterranean minimap + mouse zoom/camera buttons */}
      {state.status.kind === 'sailing' && (
        <div className="fixed bottom-11 right-2.5 z-20 flex flex-col items-end gap-1.5 pointer-events-auto">
          <div className="nautical-hud rounded-lg p-1 flex items-center gap-1">
            <button
              type="button"
              onClick={onFocusShip}
              className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer inline-flex items-center gap-1 transition ${
                cameraFollowing
                  ? 'bg-[#1a344c]/90 text-[#c7d6e0] hover:bg-[#234766]'
                  : 'bg-[#e9c46a] text-[#1c1308] shadow'
              }`}
              title="카메라를 내 선박으로 이동 및 추적"
            >
              <CompassIcon className="w-3 h-3" />
              내 배로
            </button>
            <button
              type="button"
              onClick={() => onAdjustZoom(0.18)}
              className="navy-btn w-6 h-6 rounded text-xs font-bold cursor-pointer leading-none"
              title="해도 확대 (+)"
              aria-label="확대"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => onAdjustZoom(-0.18)}
              className="navy-btn w-6 h-6 rounded text-xs font-bold cursor-pointer leading-none"
              title="해도 축소 (-)"
              aria-label="축소"
            >
              −
            </button>
          </div>

          <div className="nautical-hud rounded-lg p-1.5 hidden sm:block">
            <div className="relative w-52 h-[104px] rounded overflow-hidden bg-[#0e2d45] border border-[#c89f52]/35">
              <svg
                viewBox={`0 0 ${worldW} ${worldH}`}
                className="w-full h-full block cursor-crosshair"
                onClick={handleMinimapClick}
              >
                <title>클릭하여 바다 지점 또는 항구로 자동 항해</title>
                {data.geometry.landPolygons.map((poly) => (
                  <polygon
                    key={poly.name}
                    points={poly.points.map(([x, y]) => `${x},${y}`).join(' ')}
                    fill="#b59e72"
                    stroke="#5c4628"
                    strokeWidth="8"
                  />
                ))}
                {routePolyline && (
                  <polyline
                    points={routePolyline}
                    fill="none"
                    stroke="#ffd166"
                    strokeWidth="18"
                    strokeDasharray="36 22"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.9"
                  />
                )}
                {routeDest && !activeRoute?.targetPortId && (
                  <circle
                    cx={routeDest.x}
                    cy={routeDest.y}
                    r="28"
                    fill="none"
                    stroke="#ffe396"
                    strokeWidth="12"
                  />
                )}
                {data.ports.map((port) => {
                  const isHl =
                    highlightedPortId === port.id || activeRoute?.targetPortId === port.id;
                  const blockaded = getActiveBlockadeForPort(state.worldEvents, port.id, state.day) !== null;
                  return (
                    <g
                      key={port.id}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlotPort(port.id);
                      }}
                    >
                      <title>{port.name}{blockaded ? ' (봉쇄 중)' : ''} — 클릭하여 자동 항해</title>
                      <circle
                        cx={port.x}
                        cy={port.y}
                        r={isHl ? 46 : blockaded ? 32 : 26}
                        fill={blockaded ? '#e06c64' : isHl ? '#ffd166' : '#e9c46a'}
                        fillOpacity={isHl || blockaded ? 1 : 0.88}
                        stroke="#0b1c2c"
                        strokeWidth="10"
                      />
                    </g>
                  );
                })}
                {/* Visible NPC fleet contacts */}
                {getVisibleNpcFleets(state.npcFleets, state.ship.x, state.ship.y).map((f) => (
                  <circle
                    key={f.id}
                    cx={f.x}
                    cy={f.y}
                    r={f.kind === 'named_pirate' || f.kind === 'rival' ? 28 : 20}
                    fill={
                      f.kind === 'merchant'
                        ? '#5ec2b7'
                        : f.kind === 'navy'
                          ? '#60a5fa'
                          : f.kind === 'privateer'
                            ? '#f59e0b'
                            : f.kind === 'named_pirate'
                              ? '#ffaa33'
                              : f.kind === 'rival'
                                ? '#c084fc'
                                : '#e06c64'
                    }
                    stroke="#0b1c2c"
                    strokeWidth="6"
                  />
                ))}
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
        </div>
      )}

      {/* Bottom single-line voyage ticker */}
      <footer className="fixed bottom-0 left-0 right-0 z-20 h-8 bg-[#081521]/92 border-t border-[#c89f52]/35 px-3 flex items-center justify-between text-[11px] text-[#e2d4b5] pointer-events-none">
        <div className="truncate flex items-center gap-2">
          {tickerEvent && (
            <span
              className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                tickerEvent.priceMultiplier > 1
                  ? 'bg-[#7d1f1f]/60 border-[#e06c64]/60 text-[#ffd2ce]'
                  : 'bg-[#1f5c38]/60 border-[#6ec991]/60 text-[#d4f7df]'
              }`}
            >
              {data.portsById.get(tickerEvent.portId)?.name ?? tickerEvent.portId} {tickerEvent.label}
            </span>
          )}
          {latestLog ? (
            <span className="truncate">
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
            </span>
          ) : (
            <span>지중해 항로를 자유롭게 개척하세요.</span>
          )}
        </div>
        <div className="hidden md:flex items-center gap-3 text-[10px] text-[#9eb6c7] shrink-0 ml-4">
          <span>바다·항구·미니맵 클릭: 자동 항해</span>
          <span>·</span>
          <span>드래그: 지도 이동</span>
          <span>·</span>
          <span>휠: 확대/축소</span>
        </div>
      </footer>
    </>
  );
}
