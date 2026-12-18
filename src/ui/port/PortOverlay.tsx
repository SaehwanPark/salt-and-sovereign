import { useEffect } from 'react';
import { getActiveBlockadeForPort, getPortOwnerId } from '../../core/index.ts';
import type { CabinAllocation, FactionId, GameState, GoodId, HuntQuestId, OfficerId, PortId, ShipId, StaticGameData } from '../../core/index.ts';
import { AnchorIcon, BookIcon, CoinIcon, CrownIcon, GobletIcon, HammerIcon, ShipIcon, WheatIcon } from '../components/Icons.tsx';
import { DiplomacyTab } from './DiplomacyTab.tsx';
import { LedgerTab } from './LedgerTab.tsx';
import { ShipyardTab } from './ShipyardTab.tsx';
import { SuppliesTab } from './SuppliesTab.tsx';
import { TavernTab } from './TavernTab.tsx';
import { TradeTab } from './TradeTab.tsx';

export type PortTabId = 'trade' | 'shipyard' | 'supplies' | 'tavern' | 'ledger' | 'diplomacy';

interface PortOverlayProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly portId: PortId;
  readonly activeTab: PortTabId;
  readonly onTabChange: (tab: PortTabId) => void;
  readonly onBuy: (goodId: GoodId, qty: number) => void;
  readonly onSell: (goodId: GoodId, qty: number) => void;
  readonly onRepair: (points?: number) => void;
  readonly onBuyShip: (shipId: ShipId) => void;
  readonly onRefitCabins: (cabins: CabinAllocation) => void;
  readonly onBuySupply: (kind: 'food' | 'water', qty: number) => void;
  readonly onAdjustCrew: (delta: number) => void;
  readonly onRest: () => void;
  readonly onHireOfficer: (officerId: OfficerId) => void;
  readonly onDismissOfficer: (officerId: OfficerId) => void;
  readonly onAcceptQuest: (questId: HuntQuestId) => void;
  readonly onAbandonQuest: (questId: HuntQuestId) => void;
  readonly onSetFalseFlag: (factionId: FactionId | null) => void;
  readonly onSignMarque: (factionId: FactionId) => void;
  readonly onResignMarque: () => void;
  readonly onPardon: (factionId: FactionId) => void;
  readonly onRunBlockade: (portId: PortId) => void;
  readonly onAssistSiege: (portId: PortId) => void;
  readonly onHighlightPort: (portId: PortId) => void;
  readonly onSailToPort: (portId: PortId) => void;
  readonly onPeekMap: () => void;
  readonly onSetSail: () => void;
}

const TABS: readonly { readonly id: PortTabId; readonly label: string; readonly keyHint: string }[] = [
  { id: 'trade', label: '교역소', keyHint: '1' },
  { id: 'shipyard', label: '조선소', keyHint: '2' },
  { id: 'supplies', label: '보급 · 선원', keyHint: '3' },
  { id: 'tavern', label: '주점 · 인물', keyHint: '4' },
  { id: 'ledger', label: '항해 장부', keyHint: '5' },
  { id: 'diplomacy', label: '총독부 · 외교', keyHint: '6' },
];

export function PortOverlay({
  state,
  data,
  portId,
  activeTab,
  onTabChange,
  onBuy,
  onSell,
  onRepair,
  onBuyShip,
  onRefitCabins,
  onBuySupply,
  onAdjustCrew,
  onRest,
  onHireOfficer,
  onDismissOfficer,
  onAcceptQuest,
  onAbandonQuest,
  onSetFalseFlag,
  onSignMarque,
  onResignMarque,
  onPardon,
  onRunBlockade,
  onAssistSiege,
  onHighlightPort,
  onSailToPort,
  onPeekMap,
  onSetSail,
}: PortOverlayProps) {
  const port = data.portsById.get(portId);
  const faction = port ? data.factionsById.get(getPortOwnerId(state.diplomacy, data, port.id)) : null;
  const blockade = port ? getActiveBlockadeForPort(state.worldEvents, port.id, state.day) : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') onTabChange('trade');
      else if (e.key === '2') onTabChange('shipyard');
      else if (e.key === '3') onTabChange('supplies');
      else if (e.key === '4') onTabChange('tavern');
      else if (e.key === '5') onTabChange('ledger');
      else if (e.key === '6') onTabChange('diplomacy');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTabChange]);

  if (!port) return null;

  const tabIcon = (id: PortTabId) => {
    switch (id) {
      case 'trade':
        return <CoinIcon className="w-3.5 h-3.5" />;
      case 'shipyard':
        return <HammerIcon className="w-3.5 h-3.5" />;
      case 'supplies':
        return <WheatIcon className="w-3.5 h-3.5" />;
      case 'tavern':
        return <GobletIcon className="w-3.5 h-3.5" />;
      case 'ledger':
        return <BookIcon className="w-3.5 h-3.5" />;
      case 'diplomacy':
        return <CrownIcon className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 pt-16 pb-16 pointer-events-none">
      <div className="parchment-panel rounded-xl w-full max-w-5xl h-full max-h-[730px] flex flex-col overflow-hidden pointer-events-auto">
        {/* Port header */}
        <div className="px-5 py-2.5 bg-gradient-to-r from-[#142d44] via-[#1a3954] to-[#142d44] text-[#f5ebd4] border-b-2 border-[#c89f52] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#c89f52]/20 border border-[#e9c46a]/60 flex items-center justify-center text-[#e9c46a]">
              <AnchorIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif-kr font-bold text-lg tracking-tight">{port.name}</h2>
                <span className="font-display text-xs text-[#e9c46a]/85">{port.englishName}</span>
                {faction && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold text-[#fff7e6] border border-[#fff7e6]/25"
                    style={{ backgroundColor: faction.color }}
                  >
                    {faction.crestSymbol} {faction.shortName}
                  </span>
                )}
                {port.isOutlawPort && (
                  <span className="px-1.5 py-0.5 rounded bg-[#4b3e37] text-[#ffd97d] border border-[#d69e2e]/50 text-[10px] font-bold">
                    무법항
                  </span>
                )}
                {!port.isOutlawPort && port.isFreePort && (
                  <span className="px-1.5 py-0.5 rounded bg-[#8a6d3b]/40 text-[#ffe396] text-[10px] font-bold">
                    자유항
                  </span>
                )}
                {blockade && (
                  <span className="px-1.5 py-0.5 rounded bg-[#9b2c2c] text-[#ffeaea] text-[10px] font-bold">
                    봉쇄 중
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#d3e0e8]/85">{port.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPeekMap}
              className="navy-btn px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
              title="정박 상태를 유지한 채 지중해 해도를 둘러봅니다"
            >
              지도 보기
            </button>
            <button
              type="button"
              onClick={onSetSail}
              className="brass-btn px-4 py-2 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <ShipIcon className="w-4 h-4" />
              출항하기
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="px-4 pt-2.5 pb-0 bg-[#dfd0ae]/65 border-b border-[#8a6d3b]/40 flex items-center gap-1.5 overflow-x-auto">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-3.5 py-2 rounded-t-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap border-x border-t ${
                  active
                    ? 'bg-[#f4e9d0] text-[#281e12] border-[#8a6d3b]/60 -mb-px pb-[9px]'
                    : 'bg-[#d4c29a]/60 text-[#5d4b33] border-transparent hover:bg-[#e7d9ba]/75'
                }`}
              >
                {tabIcon(tab.id)}
                {tab.label}
                <span className="text-[10px] opacity-60 ml-0.5">[{tab.keyHint}]</span>
              </button>
            );
          })}
        </div>

        {/* Tab body */}
        <div className="flex-1 min-h-0 p-3 overflow-hidden">
          {activeTab === 'trade' && (
            <TradeTab
              state={state}
              data={data}
              portId={portId}
              onBuy={onBuy}
              onSell={onSell}
            />
          )}
          {activeTab === 'shipyard' && (
            <ShipyardTab
              state={state}
              data={data}
              portId={portId}
              onRepair={onRepair}
              onBuyShip={onBuyShip}
              onRefitCabins={onRefitCabins}
            />
          )}
          {activeTab === 'supplies' && (
            <SuppliesTab
              state={state}
              data={data}
              onBuySupply={onBuySupply}
              onAdjustCrew={onAdjustCrew}
              onRest={onRest}
            />
          )}
          {activeTab === 'tavern' && (
            <TavernTab
              state={state}
              data={data}
              portId={portId}
              onHireOfficer={onHireOfficer}
              onDismissOfficer={onDismissOfficer}
              onAcceptQuest={onAcceptQuest}
              onAbandonQuest={onAbandonQuest}
              onHighlightPort={onHighlightPort}
              onSailToPort={onSailToPort}
            />
          )}
          {activeTab === 'ledger' && (
            <LedgerTab
              state={state}
              data={data}
              portId={portId}
              onHighlightPort={onHighlightPort}
              onSailToPort={onSailToPort}
            />
          )}
          {activeTab === 'diplomacy' && (
            <DiplomacyTab
              state={state}
              data={data}
              dockedPortId={portId}
              onSetFalseFlag={onSetFalseFlag}
              onSignMarque={onSignMarque}
              onResignMarque={onResignMarque}
              onPardon={onPardon}
            onRunBlockade={onRunBlockade}
            onAssistSiege={onAssistSiege}
            />
          )}
        </div>
      </div>
    </div>
  );
}
