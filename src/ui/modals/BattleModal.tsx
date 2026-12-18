import {
  canBoard,
  getBroadsideTiles,
  getFleeChancePct,
  getWindCompassLabel,
  WORLD_CONSTANTS,
} from '../../core/index.ts';
import type {
  BattleAction,
  BattleHeading,
  BattleShipUnit,
  BattleState,
  CaptureChoice,
  GoodId,
  StaticGameData,
} from '../../core/index.ts';

interface BattleModalProps {
  readonly battle: BattleState;
  readonly data: StaticGameData;
  readonly onAction: (action: BattleAction) => void;
  readonly onFinish: (captureChoice?: CaptureChoice) => void;
}

const HEADING_DEG: Readonly<Record<BattleHeading, number>> = {
  0: 0,
  1: 90,
  2: 180,
  3: -90,
};

const CELL = 58;

function ShipToken({
  unit,
  isPlayer,
}: {
  readonly unit: BattleShipUnit;
  readonly isPlayer: boolean;
}) {
  const cx = unit.x * CELL + CELL / 2;
  const cy = unit.y * CELL + CELL / 2;
  const hullPct = Math.max(0, Math.min(100, Math.round((unit.hull / unit.maxHull) * 100)));

  return (
    <g transform={`translate(${cx}, ${cy})`}>
      {/* Subtle selection ring */}
      <circle
        r={22}
        fill={isPlayer ? 'rgba(233, 196, 106, 0.16)' : 'rgba(224, 108, 100, 0.18)'}
        stroke={isPlayer ? '#e9c46a' : '#e06c64'}
        strokeWidth={unit.bracing ? 2.5 : 1.5}
        strokeDasharray={unit.bracing ? '4 2' : undefined}
      />
      {/* Oriented top-down vessel */}
      <g transform={`rotate(${HEADING_DEG[unit.heading]})`}>
        <path
          d="M 16 0 Q 6 9 -12 8 L -15 4 L -15 -4 L -12 -8 Q 6 -9 16 0 Z"
          fill={isPlayer ? '#6a4424' : '#2d201d'}
          stroke={isPlayer ? '#e9c46a' : '#e06c64'}
          strokeWidth="1.5"
        />
        {/* Main sail */}
        <path
          d="M -2 -12 Q 7 0 -2 12 Q 1 0 -2 -12 Z"
          fill={isPlayer ? '#f7ecd3' : '#4f3a3a'}
          stroke={isPlayer ? '#8b7355' : '#d6635b'}
          strokeWidth="1"
        />
        <circle cx="2" cy="0" r="2" fill="#2c1c0f" />
      </g>
      {/* Hull mini bar */}
      <rect x={-18} y={19} width={36} height={4} rx={2} fill="#0a1622" />
      <rect
        x={-18}
        y={19}
        width={(36 * hullPct) / 100}
        height={4}
        rx={2}
        fill={hullPct > 45 ? '#6ec991' : '#e06c64'}
      />
    </g>
  );
}

export function BattleModal({ battle, data, onAction, onFinish }: BattleModalProps) {
  const isPlayerTurn = battle.phase.kind === 'player_turn';
  const ap = battle.phase.kind === 'player_turn' ? battle.phase.ap : 0;
  const portTiles = getBroadsideTiles(battle.player, 'port', battle.gridWidth, battle.gridHeight);
  const stbdTiles = getBroadsideTiles(battle.player, 'starboard', battle.gridWidth, battle.gridHeight);
  const enemyInPort = portTiles.some((t) => t.x === battle.enemy.x && t.y === battle.enemy.y);
  const enemyInStbd = stbdTiles.some((t) => t.x === battle.enemy.x && t.y === battle.enemy.y);
  const boardReady = canBoard(battle);
  const fleeChance = getFleeChancePct(battle);
  const windLabel = getWindCompassLabel(battle.windAngleRad);

  const svgW = battle.gridWidth * CELL;
  const svgH = battle.gridHeight * CELL;

  const tileMap = new Map<string, 'port' | 'stbd'>();
  if (isPlayerTurn) {
    for (const t of portTiles) tileMap.set(`${t.x},${t.y}`, 'port');
    for (const t of stbdTiles) tileMap.set(`${t.x},${t.y}`, 'stbd');
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#050d16]/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="parchment-panel rounded-xl w-full max-w-4xl max-h-[95vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 py-2.5 bg-gradient-to-r from-[#142d44] via-[#1c3a52] to-[#341c1c] text-[#f5ebd4] border-b-2 border-[#c89f52] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-[#e9c46a] text-sm">
              TURN {battle.turn}
            </span>
            <h2 className="font-serif-kr font-bold text-base">
              {battle.player.name} vs {battle.enemy.name}
            </h2>
            <span className="text-[11px] text-[#c7d6e0]">
              {data.factionsById.get(battle.enemyFactionId)?.shortName ?? ''} · 선장 {battle.enemyCaptain}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="px-2 py-0.5 rounded bg-[#0c2135] border border-[#c89f52]/50 text-[#ffe396]">
              풍향: {windLabel} (순풍 +1칸 · +12% 피해)
            </span>
            {isPlayerTurn && (
              <span className="px-2 py-0.5 rounded bg-[#c89f52]/20 border border-[#e9c46a] text-[#fff4d4] font-bold tabular-nums">
                행동력 {ap}/{WORLD_CONSTANTS.BATTLE_MAX_AP}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-auto p-3 grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-3">
          {/* Left: Tactical SVG sea grid + controls */}
          <div className="flex flex-col gap-2.5">
            <div className="rounded-lg overflow-hidden border-2 border-[#8a6d3b]/70 bg-[#0d2d45] shadow-inner">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto block">
                <defs>
                  <linearGradient id="battleSea" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#143c59" />
                    <stop offset="100%" stopColor="#0a2236" />
                  </linearGradient>
                </defs>
                <rect x={0} y={0} width={svgW} height={svgH} fill="url(#battleSea)" />

                {/* Grid tiles + broadside firing lanes */}
                {Array.from({ length: battle.gridHeight }).map((_, y) =>
                  Array.from({ length: battle.gridWidth }).map((__, x) => {
                    const arc = tileMap.get(`${x},${y}`);
                    const fill =
                      arc === 'port'
                        ? 'rgba(110, 194, 220, 0.22)'
                        : arc === 'stbd'
                          ? 'rgba(233, 196, 106, 0.22)'
                          : 'transparent';
                    return (
                      <rect
                        key={`${x}-${y}`}
                        x={x * CELL}
                        y={y * CELL}
                        width={CELL}
                        height={CELL}
                        fill={fill}
                        stroke="rgba(218, 242, 247, 0.14)"
                        strokeWidth={1}
                      />
                    );
                  }),
                )}

                {/* Subtle wind indicator arrow in top-right corner */}
                <g transform={`translate(${svgW - 34}, 30)`}>
                  <circle r={18} fill="rgba(8, 21, 33, 0.72)" stroke="#c89f52" strokeWidth={1.2} />
                  <g transform={`rotate(${HEADING_DEG[battle.windHeading] + 90})`}>
                    <polygon points="0,-11 5,5 0,2 -5,5" fill="#e9c46a" />
                  </g>
                </g>

                <ShipToken unit={battle.player} isPlayer={true} />
                <ShipToken unit={battle.enemy} isPlayer={false} />
              </svg>
            </div>

            {/* Action buttons or Resolution overlay */}
            {battle.phase.kind === 'player_turn' ? (
              <div className="parchment-card rounded-lg p-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={ap <= 0}
                  onClick={() => onAction({ type: 'move_forward' })}
                  className="navy-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  전진 {battle.player.heading === battle.windHeading ? '(순풍 2칸)' : '(1칸)'}
                </button>
                <button
                  type="button"
                  disabled={ap <= 0}
                  onClick={() => onAction({ type: 'turn_left' })}
                  className="navy-btn px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  ↺ 좌선회
                </button>
                <button
                  type="button"
                  disabled={ap <= 0}
                  onClick={() => onAction({ type: 'turn_right' })}
                  className="navy-btn px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  ↻ 우선회
                </button>
                <button
                  type="button"
                  disabled={ap <= 0 || !enemyInPort}
                  onClick={() => onAction({ type: 'broadside_port' })}
                  className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                    enemyInPort ? 'brass-btn' : 'navy-btn'
                  }`}
                >
                  좌현 포격 {enemyInPort ? '!' : ''}
                </button>
                <button
                  type="button"
                  disabled={ap <= 0 || !enemyInStbd}
                  onClick={() => onAction({ type: 'broadside_starboard' })}
                  className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                    enemyInStbd ? 'brass-btn' : 'navy-btn'
                  }`}
                >
                  우현 포격 {enemyInStbd ? '!' : ''}
                </button>
                <button
                  type="button"
                  disabled={!boardReady}
                  onClick={() => onAction({ type: 'board' })}
                  className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                    boardReady ? 'bg-[#9b2c2c] text-[#fff4e6] border border-[#e9c46a]' : 'navy-btn'
                  }`}
                >
                  접현 백병전
                </button>
                <button
                  type="button"
                  disabled={ap <= 0 || battle.player.bracing}
                  onClick={() => onAction({ type: 'brace' })}
                  className="navy-btn px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  방어·수리
                </button>
                <button
                  type="button"
                  onClick={() => onAction({ type: 'flee' })}
                  className="navy-btn px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  도주 ({fleeChance}%)
                </button>
                <button
                  type="button"
                  onClick={() => onAction({ type: 'end_turn' })}
                  className="brass-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer ml-auto"
                >
                  턴 종료
                </button>
              </div>
            ) : (
              <div className="parchment-card rounded-lg p-3.5 text-xs flex flex-col gap-2.5 border-2 border-[#c89f52]">
                {battle.phase.kind === 'victory_sunk' && (
                  <>
                    <div className="font-serif-kr font-bold text-base text-[#1f5c38]">
                      격침 승리! 전리품 인양
                    </div>
                    <p className="text-[#463621] tabular-nums">
                      약탈 금화: <strong>+{battle.phase.loot.ducats.toLocaleString()} 두카트</strong>
                      {Object.keys(battle.phase.loot.cargo).length > 0 && (
                        <>
                          {' '}· 화물:{' '}
                          {Object.entries(battle.phase.loot.cargo)
                            .map(([gid, q]) => `${data.goodsById.get(gid as GoodId)?.name ?? gid} ${q}`)
                            .join(', ')}
                        </>
                      )}
                    </p>
                    <div>
                      <button type="button" onClick={() => onFinish()} className="brass-btn px-4 py-2 rounded font-bold cursor-pointer">
                        항해 계속하기
                      </button>
                    </div>
                  </>
                )}
                {battle.phase.kind === 'victory_captured' && (() => {
                  const prizeDef = data.shipsById.get(battle.phase.capturedShipId);
                  return (
                    <>
                      <div className="font-serif-kr font-bold text-base text-[#7a5200]">
                        나포 성공! {prizeDef?.name ?? battle.phase.capturedShipId} 확보
                      </div>
                      <p className="text-[#463621] tabular-nums">
                        약탈 금화: <strong>+{battle.phase.loot.ducats.toLocaleString()} 두카트</strong>
                        {Object.keys(battle.phase.loot.cargo).length > 0 && (
                          <>
                            {' '}· 화물:{' '}
                            {Object.entries(battle.phase.loot.cargo)
                              .map(([gid, q]) => `${data.goodsById.get(gid as GoodId)?.name ?? gid} ${q}`)
                              .join(', ')}
                          </>
                        )}
                      </p>
                      {prizeDef && (
                        <div className="rounded bg-[#dfd0ae]/55 border border-[#8a6d3b]/25 px-2.5 py-1.5 text-[11px] text-[#463621] tabular-nums">
                          나포선 제원: 적재 <strong>{prizeDef.maxCargo}</strong> · 내구 <strong>{prizeDef.maxHull}</strong> · 기본 포문 <strong>{prizeDef.baseCannons}</strong> · 항속 <strong>{prizeDef.speed}</strong>
                          <span className="ml-1.5 text-[10px] text-[#6b5638]">(초과 화물은 자동 현금 정산)</span>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onFinish('sell_prize')}
                          className="brass-btn px-4 py-2 rounded font-bold cursor-pointer tabular-nums"
                        >
                          나포선 즉시 매각 (+{battle.phase.loot.prizeShipValue.toLocaleString()})
                        </button>
                        <button
                          type="button"
                          onClick={() => onFinish('keep_ship')}
                          className="navy-btn px-4 py-2 rounded font-bold cursor-pointer"
                        >
                          새 기함으로 편입 (기존선 보상판매)
                        </button>
                      </div>
                    </>
                  );
                })()}
                {battle.phase.kind === 'fled' && (
                  <>
                    <div className="font-serif-kr font-bold text-base text-[#1b3a54]">철수 성공</div>
                    <p className="text-[#463621]">적 함대의 포위를 벗어나 항로를 재정비합니다.</p>
                    <div>
                      <button type="button" onClick={() => onFinish()} className="brass-btn px-4 py-2 rounded font-bold cursor-pointer">
                        해도로 복귀
                      </button>
                    </div>
                  </>
                )}
                {battle.phase.kind === 'defeated' && (
                  <>
                    <div className="font-serif-kr font-bold text-base text-[#9b2c2c]">패배 · 긴급 예인</div>
                    <p className="text-[#463621]">가장 가까운 항구로 안전하게 예인됩니다. 선체를 수리하고 전열을 가다듬으세요.</p>
                    <div>
                      <button type="button" onClick={() => onFinish()} className="brass-btn px-4 py-2 rounded font-bold cursor-pointer">
                        항구로 이동
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Unit stats & Battle log */}
          <div className="flex flex-col gap-2.5 text-xs min-h-0">
            <div className="parchment-card rounded-lg p-2.5 tabular-nums">
              <div className="font-bold text-[#1b3a54] mb-1">아군 · {battle.player.name}</div>
              <div>내구도 {battle.player.hull}/{battle.player.maxHull}</div>
              <div>선원 {battle.player.crew}/{battle.player.maxCrew} · 사기 {battle.player.morale}%</div>
              <div>포문 {battle.player.cannons}문 {battle.player.bracing ? '· [방어중]' : ''}</div>
            </div>

            <div className="parchment-card rounded-lg p-2.5 tabular-nums">
              <div className="font-bold text-[#9b2c2c] mb-1">적군 · {battle.enemy.name}</div>
              <div>내구도 {battle.enemy.hull}/{battle.enemy.maxHull}</div>
              <div>선원 {battle.enemy.crew}/{battle.enemy.maxCrew} · 사기 {battle.enemy.morale}%</div>
              <div>포문 {battle.enemy.cannons}문</div>
            </div>

            <div className="parchment-card rounded-lg p-2.5 flex-1 min-h-[140px] max-h-[260px] overflow-auto nautical-scroll">
              <div className="font-bold text-[#281e12] mb-1.5">전투 기록</div>
              <ul className="space-y-1 text-[11px]">
                {battle.log.map((entry) => (
                  <li
                    key={entry.id}
                    className={
                      entry.tone === 'gold'
                        ? 'text-[#7a5200] font-bold'
                        : entry.tone === 'warning' || entry.tone === 'enemy'
                          ? 'text-[#8c2323]'
                          : entry.tone === 'player'
                            ? 'text-[#1b3a54] font-semibold'
                            : 'text-[#4f3e29]'
                    }
                  >
                    <span className="opacity-60 mr-1">[T{entry.turn}]</span>
                    {entry.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
