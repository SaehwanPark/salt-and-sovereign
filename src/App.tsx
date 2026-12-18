import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  abandonHuntQuest,
  acceptHuntQuest,
  adjustCrew,
  applyBattleResolution,
  assistPortSiege,
  buyGood,
  buyShip,
  buySupplies,
  createInitialGameState,
  createNavalBattle,
  dismissOfficer,
  executeBattleAction,
  hireOfficer,
  loadStaticGameData,
  pardonWithFaction,
  planSeaRoute,
  refitCabins,
  repairShip,
  resignLetterOfMarque,
  restAtPort,
  runBlockade,
  sellGood,
  setFalseFlag,
  setNpcFleetCooldown,
  setSail,
  signLetterOfMarque,
  WORLD_CONSTANTS,
} from './core/index.ts';
import type {
  BattleAction,
  BattleState,
  CabinAllocation,
  CaptureChoice,
  FactionId,
  GameState,
  GoodId,
  HuntQuestId,
  NpcFleetState,
  OfficerId,
  PortId,
  ShipId,
  SpeedScale,
} from './core/index.ts';
import { soundEngine } from './audio/soundEngine.ts';
import { WorldMapScene } from './game/WorldMapScene.ts';
import type { ActiveRouteSnapshot } from './game/WorldMapScene.ts';
import {
  getMostRecentSlotId,
  hasAnyValidSave,
  loadFromSlot,
  saveToSlot,
} from './storage/saveStorage.ts';
import { VoyageHud } from './ui/hud/VoyageHud.tsx';
import { TutorialChecklist } from './ui/hud/TutorialChecklist.tsx';
import { BattleModal } from './ui/modals/BattleModal.tsx';
import { DiplomacyModal } from './ui/modals/DiplomacyModal.tsx';
import { EncounterModal } from './ui/modals/EncounterModal.tsx';
import { HelpCreditsModal } from './ui/modals/HelpCreditsModal.tsx';
import { SaveLoadModal } from './ui/modals/SaveLoadModal.tsx';
import { TitleOverlay } from './ui/modals/TitleOverlay.tsx';
import { PortOverlay } from './ui/port/PortOverlay.tsx';
import type { PortTabId } from './ui/port/PortOverlay.tsx';
import {
  PlaytestSession,
  mountBrowserPlaytestBridge,
  parsePlaytestUrlConfig,
} from './playtest/index.ts';

interface ToastState {
  readonly id: number;
  readonly text: string;
  readonly tone: 'info' | 'gold' | 'warning';
}

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  NOT_DOCKED: '항구에 정박 중일 때만 가능합니다.',
  INSUFFICIENT_STOCK: '항구 재고가 부족합니다.',
  INSUFFICIENT_FUNDS: '보유 두카트가 부족합니다.',
  CARGO_FULL: '화물칸이 가득 찼습니다.',
  INSUFFICIENT_CARGO: '보유 화물이 부족합니다.',
  CARGO_TOO_HEAVY: '적재된 화물이 새 선박의 용량을 초과합니다.',
  SHIP_NOT_AVAILABLE: '이 항구 조선소에서 건조할 수 없는 선박입니다.',
  CREW_OUT_OF_RANGE: '선박의 허용 선원 인원을 벗어납니다.',
  NO_SUPPLIES: '식량과 식수가 부족해 출항할 수 없습니다. 보급 탭에서 채워주세요.',
  ALREADY_FULL_HULL: '이미 선체가 완벽한 상태입니다.',
  ROSTER_FULL: '고용 가능한 항해사 정원(3명)이 가득 찼습니다.',
  ALREADY_HIRED: '이미 승선 중인 항해사입니다.',
  NOT_IN_TAVERN: '현재 이 항구 주점에 없는 인물입니다.',
  CARGO_EXCEEDS_CAPACITY: '현재 화물이 새 화물칸 용량을 초과합니다.',
  CREW_EXCEEDS_CAPACITY: '현재 선원이 새 선원실 정원을 초과합니다.',
  INVALID_SLOTS: '선실 총 슬롯 수가 일치하지 않습니다.',
  PORT_HOSTILE: '적대 항구라 입항이 거부되었습니다! 위장 깃발·무법항(튀니스)·사면을 이용하세요.',
  HOSTILE_FACTION: '적대 관계인 국가와는 사략 면허를 맺을 수 없습니다.',
  INSUFFICIENT_REPUTATION: '사략 면허 발급에는 평판 10 이상이 필요합니다.',
  PARDON_NOT_AVAILABLE: '이 항구에서는 해당 국가 사면을 중개할 수 없습니다 (무법항/자유항 이용).',
  ALREADY_AT_PEACE: '이미 적대 상태가 아니며 현상금도 없습니다.',
  NO_MARQUE: '보유 중인 사략 면허가 없습니다.',
  SAME_FLAG: '이미 동일한 깃발을 게양 중입니다.',
  NO_ACTIVE_BLOCKADE: '현재 이 항구에는 활성 봉쇄가 없습니다.',
  NOT_NEAR_PORT: '항구에 정박하거나 충분히 근접해야 합니다.',
  CANNOT_CAPTURE_PORT: '자유항·무법항 및 비교전 항구는 점령할 수 없습니다.',
  LAST_PORT_PROTECTED: '세력의 마지막 남은 거점 항구는 보호됩니다.',
  UNKNOWN_QUEST: '의뢰 정보를 찾을 수 없습니다.',
  QUEST_NOT_AVAILABLE: '현재 수락할 수 없는 의뢰입니다.',
  QUEST_NOT_ACTIVE: '진행 중인 의뢰가 아닙니다.',
  MAX_ACTIVE_QUESTS: `동시에 최대 ${WORLD_CONSTANTS.MAX_ACTIVE_QUESTS}건의 의뢰만 추적할 수 있습니다.`,
};

export function App() {
  const data = useMemo(() => loadStaticGameData(), []);
  const playtestConfig = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parsePlaytestUrlConfig(window.location.search)
        : parsePlaytestUrlConfig(''),
    [],
  );
  const initialState = useMemo(
    () =>
      createInitialGameState(
        data,
        playtestConfig.enabled
          ? {
              ...(playtestConfig.startingPortId !== undefined
                ? { startingPortId: playtestConfig.startingPortId }
                : {}),
              ...(playtestConfig.seed !== undefined ? { seed: playtestConfig.seed } : {}),
            }
          : {},
      ),
    [data, playtestConfig],
  );

  const [gameState, setGameState] = useState<GameState>(initialState);
  const [showTitle, setShowTitle] = useState(true);
  const [portModalOpen, setPortModalOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<PortTabId>('trade');
  const [speedScale, setSpeedScale] = useState<SpeedScale>(1);
  const [muted, setMuted] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showDiplomacyModal, setShowDiplomacyModal] = useState(false);
  const [encounterFleet, setEncounterFleet] = useState<NpcFleetState | null>(null);
  const [activeBattle, setActiveBattle] = useState<BattleState | null>(null);
  const [highlightedPortId, setHighlightedPortId] = useState<PortId | null>(null);
  const [activeRoute, setActiveRoute] = useState<ActiveRouteSnapshot | null>(null);
  const [cameraFollowing, setCameraFollowing] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [tutorialDismissed, setTutorialDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('salt_sovereign_tutorial_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const handleDismissTutorial = useCallback(() => {
    setTutorialDismissed(true);
    try {
      window.localStorage.setItem('salt_sovereign_tutorial_dismissed', '1');
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }, []);

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<WorldMapScene | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(1);
  const playtestSessionRef = useRef<PlaytestSession | null>(null);
  const latestStateRef = useRef<GameState>(initialState);
  latestStateRef.current = gameState;

  const showToast = useCallback((text: string, tone: 'info' | 'gold' | 'warning') => {
    const id = toastIdRef.current++;
    setToast({ id, text, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3000);
  }, []);

  const commitState = useCallback((next: GameState) => {
    setGameState(next);
    sceneRef.current?.syncExternalState(next);
  }, []);

  // Mount Phaser 3 world scene once.
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const scene = new WorldMapScene(data, initialState, {
      onStateUpdate: (s) => setGameState(s),
      onDock: (s, portId) => {
        setGameState(s);
        setPortModalOpen(true);
        setActiveTab('trade');
        saveToSlot('auto', s);
        const port = data.portsById.get(portId);
        showToast(`${port ? port.name : '항구'}에 입항했습니다 (자동 저장됨).`, 'info');
      },
      onRescue: (s, portId) => {
        setGameState(s);
        setPortModalOpen(true);
        setActiveTab('supplies');
        saveToSlot('auto', s);
        const port = data.portsById.get(portId);
        showToast(
          `긴급 구조되어 ${port ? port.name : '항구'}로 예인되었습니다. 보급을 확인하세요!`,
          'warning',
        );
      },
      onToast: showToast,
      onRouteChange: (route) => {
        setActiveRoute(route);
        if (route && route.targetPortId === null) {
          setHighlightedPortId(null);
          sceneRef.current?.setHighlightedPort(null);
        }
      },
      onCameraFollowChange: (following) => setCameraFollowing(following),
      onEncounter: (s, fleet) => {
        setGameState(s);
        setEncounterFleet(fleet);
        sceneRef.current?.setInteractionPaused(true);
      },
    });
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: host.clientWidth || window.innerWidth,
      height: host.clientHeight || window.innerHeight,
      backgroundColor: '#0b1c2c',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [scene],
      render: {
        antialias: true,
        pixelArt: false,
      },
      input: {
        keyboard: true,
      },
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
    };
  }, [data, initialState, showToast]);

  // Global keyboard shortcuts (mute, help, Escape).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'm' || e.key === 'M') {
        const nextMuted = soundEngine.toggleMute();
        setMuted(nextMuted);
        showToast(nextMuted ? '소리가 꺼졌습니다.' : '바다 환경음과 효과음이 켜졌습니다.', 'info');
      } else if (e.key === '?') {
        setShowHelpModal((v) => !v);
      } else if (e.key === 'Escape') {
        if (showSaveModal) setShowSaveModal(false);
        else if (showHelpModal) setShowHelpModal(false);
        else if (showDiplomacyModal) setShowDiplomacyModal(false);
        else if (!showTitle && portModalOpen && gameState.status.kind === 'docked') {
          setPortModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.status.kind, portModalOpen, showDiplomacyModal, showHelpModal, showSaveModal, showTitle, showToast]);

  const handleNewGame = useCallback(
    (startPortId: PortId, seed?: number) => {
      soundEngine.unlock();
      soundEngine.play('bell');
      const fresh = createInitialGameState(data, {
        startingPortId: startPortId,
        ...(seed !== undefined ? { seed } : {}),
      });
      commitState(fresh);
      setShowTitle(false);
      setPortModalOpen(true);
      setActiveTab('trade');
      setHighlightedPortId(null);
      sceneRef.current?.setTitleMode(false);
      sceneRef.current?.focusShip();
      saveToSlot('auto', fresh);
    },
    [commitState, data],
  );

  const handleContinue = () => {
    soundEngine.unlock();
    const recentSlot = getMostRecentSlotId(data);
    if (!recentSlot) {
      handleNewGame('lisbon' as PortId);
      return;
    }
    const loaded = loadFromSlot(recentSlot, data);
    if (!loaded.ok) {
      showToast(loaded.error, 'warning');
      return;
    }
    soundEngine.play('bell');
    commitState(loaded.value.state);
    setShowTitle(false);
    setPortModalOpen(loaded.value.state.status.kind === 'docked');
    sceneRef.current?.setTitleMode(false);
    sceneRef.current?.focusShip();
    showToast(`${loaded.value.state.day}일차 항해 일지를 불러왔습니다.`, 'gold');
  };

  const handleBuy = (goodId: GoodId, qty: number) => {
    const res = buyGood(gameState, data, goodId, qty);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('coin');
    commitState(res.value.state);
    const good = data.goodsById.get(goodId);
    showToast(
      `${good?.name ?? goodId} ${qty}단위 매입 (-${res.value.totalCost.toLocaleString()})`,
      'info',
    );
  };

  const handleSell = (goodId: GoodId, qty: number) => {
    const res = sellGood(gameState, data, goodId, qty);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('coin');
    commitState(res.value.state);
    const good = data.goodsById.get(goodId);
    const sign = res.value.profit >= 0 ? '+' : '';
    showToast(
      `${good?.name ?? goodId} ${qty}단위 매각 (순익 ${sign}${res.value.profit.toLocaleString()})`,
      res.value.profit >= 0 ? 'gold' : 'warning',
    );
  };

  const handleRepair = (points?: number) => {
    const res = repairShip(gameState, data, points);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('hammer');
    commitState(res.value.state);
    showToast(`선체 +${res.value.repaired} 수리 완료`, 'info');
  };

  const handleBuyShip = (shipId: ShipId) => {
    const res = buyShip(gameState, data, shipId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('hammer');
    commitState(res.value.state);
    const ship = data.shipsById.get(shipId);
    showToast(
      shipId === WORLD_CONSTANTS.GOAL_SHIP_ID
        ? `축하합니다! 기함 ${ship?.name ?? shipId}을(를) 진수했습니다!`
        : `${ship?.name ?? shipId}(으)로 기함을 교체했습니다.`,
      'gold',
    );
    saveToSlot('auto', res.value.state);
  };

  const handleBuySupply = (kind: 'food' | 'water', qty: number) => {
    const res = buySupplies(gameState, kind, qty);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('coin');
    commitState(res.value.state);
    showToast(
      `${kind === 'food' ? '식량' : '식수'} +${qty}단위 보급 완료`,
      'info',
    );
  };

  const handleAdjustCrew = (delta: number) => {
    const res = adjustCrew(gameState, data, delta);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('click');
    commitState(res.value.state);
  };

  const handleRest = () => {
    const res = restAtPort(gameState, data);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('bell');
    commitState(res.value.state);
    showToast('하루 휴식으로 선원 사기가 회복되었습니다.', 'info');
  };

  const handleHireOfficer = (officerId: OfficerId) => {
    const res = hireOfficer(gameState, data, officerId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('coin');
    commitState(res.value.state);
    showToast(`${res.value.officer.name} 항해사를 영입했습니다!`, 'gold');
  };

  const handleDismissOfficer = (officerId: OfficerId) => {
    const res = dismissOfficer(gameState, data, officerId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('click');
    commitState(res.value);
    showToast('항해사와의 계약을 종료했습니다.', 'info');
  };

  const handleRefitCabins = (cabins: CabinAllocation) => {
    const res = refitCabins(gameState, data, cabins);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('hammer');
    commitState(res.value.state);
    showToast(`선실 개조 완료 (-${res.value.cost.toLocaleString()} 두카트)`, 'info');
  };

  const handleSetSail = () => {
    const res = setSail(gameState, data);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      if (res.error === 'NO_SUPPLIES') setActiveTab('supplies');
      return;
    }
    soundEngine.play('sail');
    commitState(res.value);
    setPortModalOpen(false);
    sceneRef.current?.setSpeedScale(speedScale === 0 ? 1 : speedScale);
    if (speedScale === 0) setSpeedScale(1);
    sceneRef.current?.focusShip();
  };

  const handleHighlightPort = (portId: PortId) => {
    setHighlightedPortId(portId);
    sceneRef.current?.setHighlightedPort(portId);
    const port = data.portsById.get(portId);
    showToast(`${port?.name ?? portId} 항구를 지도에 강조 표시했습니다.`, 'info');
  };

  const handlePlotPort = (portId: PortId) => {
    setHighlightedPortId(portId);
    sceneRef.current?.setHighlightedPort(portId);
    sceneRef.current?.sailTowardPort(portId);
  };

  const handlePlotSeaPoint = (worldX: number, worldY: number) => {
    sceneRef.current?.sailToPoint(worldX, worldY);
  };

  const handleClearRoute = () => {
    sceneRef.current?.clearRoute();
    showToast('항로를 취소했습니다.', 'info');
  };

  const handleFocusShip = () => {
    sceneRef.current?.focusShip();
  };

  const handleAdjustZoom = (delta: number) => {
    sceneRef.current?.adjustZoom(delta);
  };

  const handleSailToPortFromLedger = (targetPortId: PortId) => {
    if (gameState.status.kind === 'docked' && gameState.status.portId === targetPortId) {
      handleHighlightPort(targetPortId);
      return;
    }
    const targetPort = data.portsById.get(targetPortId);
    if (!targetPort) {
      showToast('알 수 없는 목적지 항구입니다.', 'warning');
      return;
    }
    // Validate sea route before departing so failed route planning never undocks the ship.
    const routeCheck = planSeaRoute(
      gameState.ship.x,
      gameState.ship.y,
      targetPort.x,
      targetPort.y,
      data,
      { targetPortId },
    );
    if (!routeCheck.ok) {
      showToast(`${targetPort.name}(으)로 이어지는 해상 항로를 찾지 못했습니다.`, 'warning');
      return;
    }
    const res = setSail(gameState, data);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      if (res.error === 'NO_SUPPLIES') setActiveTab('supplies');
      return;
    }
    soundEngine.play('sail');
    commitState(res.value);
    setPortModalOpen(false);
    setHighlightedPortId(targetPortId);
    sceneRef.current?.setHighlightedPort(targetPortId);
    sceneRef.current?.setSpeedScale(speedScale === 0 ? 1 : speedScale);
    if (speedScale === 0) setSpeedScale(1);
    sceneRef.current?.focusShip();
    sceneRef.current?.sailTowardPort(targetPortId);
  };

  const handleSpeedChange = (scale: SpeedScale) => {
    setSpeedScale(scale);
    sceneRef.current?.setSpeedScale(scale);
  };

  const handleToggleMute = () => {
    setMuted(soundEngine.toggleMute());
  };

  const handleSetFalseFlag = (factionId: FactionId | null) => {
    const res = setFalseFlag(gameState, data, factionId);
    if (!res.ok) {
      if (res.error !== 'SAME_FLAG') {
        showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      }
      return;
    }
    soundEngine.play('click');
    commitState(res.value);
    const label = factionId
      ? `${data.factionsById.get(factionId)?.shortName ?? factionId} 위장 깃발 게양`
      : '중립 자유 깃발 게양';
    showToast(label, factionId ? 'warning' : 'info');
  };

  const handleSignMarque = (factionId: FactionId) => {
    const res = signLetterOfMarque(gameState, data, factionId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('fanfare');
    commitState(res.value);
    const name = data.factionsById.get(factionId)?.shortName ?? factionId;
    showToast(`${name} 사략 면허를 발급받았습니다!`, 'gold');
  };

  const handleResignMarque = () => {
    const res = resignLetterOfMarque(gameState, data);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('click');
    commitState(res.value);
    showToast('사략 면허를 반납했습니다.', 'info');
  };

  const handlePardon = (factionId: FactionId) => {
    const res = pardonWithFaction(gameState, data, factionId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('coin');
    commitState(res.value.state);
    const name = data.factionsById.get(factionId)?.shortName ?? factionId;
    showToast(`${name} 사면·뇌물 완료! 관계가 중립으로 초기화되었습니다.`, 'gold');
  };

  const handleAcceptQuest = (questId: HuntQuestId) => {
    const res = acceptHuntQuest(gameState, questId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('bell');
    commitState(res.value);
    showToast('토벌 의뢰를 수락했습니다! 해도에서 목표 함대를 추적하세요.', 'gold');
  };

  const handleAbandonQuest = (questId: HuntQuestId) => {
    const res = abandonHuntQuest(gameState, questId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    commitState(res.value);
    showToast('진행 중이던 의뢰를 포기했습니다.', 'info');
  };

  const handleRunBlockade = (portId: PortId) => {
    const res = runBlockade(gameState, data, portId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play(res.value.succeeded ? 'fanfare' : 'cannon');
    commitState(res.value.state);
    showToast(
      res.value.succeeded
        ? `봉쇄 돌파 성공! 순수익 +${res.value.ducatsDelta}두카트 · 평판 상승`
        : `봉쇄 돌파 실패! 내구도 -${res.value.hullDamage}`,
      res.value.succeeded ? 'gold' : 'warning',
    );
  };

  const handleAssistSiege = (portId: PortId) => {
    const res = assistPortSiege(gameState, data, portId);
    if (!res.ok) {
      showToast(ERROR_MESSAGES[res.error] ?? res.error, 'warning');
      return;
    }
    soundEngine.play('fanfare');
    commitState(res.value.state);
    const portName = data.portsById.get(portId)?.name ?? portId;
    const ownerName = data.factionsById.get(res.value.newOwnerId)?.shortName ?? res.value.newOwnerId;
    showToast(`${portName} 항구 점령 완료! 새 관할: ${ownerName}`, 'gold');
  };

  const handleAvoidEncounter = () => {
    if (!encounterFleet) return;
    const next: GameState = {
      ...gameState,
      npcFleets: setNpcFleetCooldown(
        gameState.npcFleets,
        encounterFleet.id,
        gameState.day + WORLD_CONSTANTS.NPC_COOLDOWN_DAYS,
      ),
    };
    commitState(next);
    setEncounterFleet(null);
    sceneRef.current?.setInteractionPaused(false);
    showToast(`${encounterFleet.name}과(와)의 교전을 회피했습니다.`, 'info');
  };

  const handleStartBattle = () => {
    if (!encounterFleet) return;
    soundEngine.play('alert');
    setActiveBattle(createNavalBattle(gameState, data, encounterFleet));
    setEncounterFleet(null);
  };

  const handleBattleAction = (action: BattleAction) => {
    if (!activeBattle) return;
    const res = executeBattleAction(activeBattle, action);
    if (!res.ok) {
      showToast('현재 위치에서 실행할 수 없는 행동입니다.', 'warning');
      return;
    }
    const next = res.value;
    if (action.type === 'broadside_port' || action.type === 'broadside_starboard') {
      soundEngine.play('cannon');
    } else if (action.type === 'board') {
      soundEngine.play('clash');
    } else if (action.type === 'turn_left' || action.type === 'turn_right' || action.type === 'move_forward') {
      soundEngine.play('sail');
    }
    if (next.phase.kind === 'victory_sunk' || next.phase.kind === 'victory_captured') {
      soundEngine.play('fanfare');
    } else if (next.phase.kind === 'defeated') {
      soundEngine.play('alert');
    }
    setActiveBattle(next);
  };

  const handleFinishBattle = (captureChoice?: CaptureChoice) => {
    if (!activeBattle) return;
    const res = applyBattleResolution(gameState, data, activeBattle, captureChoice);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return;
    }
    commitState(res.value);
    setActiveBattle(null);
    sceneRef.current?.setInteractionPaused(false);
    if (res.value.status.kind === 'docked') {
      setPortModalOpen(true);
      setActiveTab('shipyard');
    }
    saveToSlot('auto', res.value);
  };

  const handleLoadState = (nextState: GameState, msg: string) => {
    commitState(nextState);
    setEncounterFleet(null);
    setActiveBattle(null);
    sceneRef.current?.setInteractionPaused(false);
    setPortModalOpen(nextState.status.kind === 'docked');
    setShowTitle(false);
    sceneRef.current?.setTitleMode(false);
    sceneRef.current?.focusShip();
    showToast(msg, 'gold');
  };

  const hasSave = useMemo(() => hasAnyValidSave(data), [data]);

  const playtestHandlersRef = useRef({
    handleNewGame,
    handleBuy,
    handleSell,
    handleBuyShip,
    handleRepair,
    handleBuySupply,
    handleAdjustCrew,
    handleRest,
    handleSetSail,
    handlePlotPort,
    handlePlotSeaPoint,
    handleClearRoute,
    handleSpeedChange,
  });
  playtestHandlersRef.current = {
    handleNewGame,
    handleBuy,
    handleSell,
    handleBuyShip,
    handleRepair,
    handleBuySupply,
    handleAdjustCrew,
    handleRest,
    handleSetSail,
    handlePlotPort,
    handlePlotSeaPoint,
    handleClearRoute,
    handleSpeedChange,
  };

  useEffect(() => {
    if (!playtestConfig.enabled) return;
    const session = new PlaytestSession({
      data,
      visibility: playtestConfig.visibility,
      ...(playtestConfig.startingPortId !== undefined
        ? { startingPortId: playtestConfig.startingPortId }
        : {}),
      ...(playtestConfig.seed !== undefined ? { seed: playtestConfig.seed } : {}),
    });
    playtestSessionRef.current = session;

    const unmount = mountBrowserPlaytestBridge({
      version: '1',
      visibility: playtestConfig.visibility,
      getState: () => latestStateRef.current,
      observe: () => {
        session.syncExternalState(latestStateRef.current);
        return session.observe();
      },
      startNewGame: (portId, seed) => {
        playtestHandlersRef.current.handleNewGame(
          portId ?? playtestConfig.startingPortId ?? ('lisbon' as PortId),
          seed ?? playtestConfig.seed,
        );
      },
      setTab: (tab) => setActiveTab(tab),
      peekMap: () => setPortModalOpen(false),
      reopenPort: () => setPortModalOpen(true),
      buy: (goodId, qty) => playtestHandlersRef.current.handleBuy(goodId, qty),
      sell: (goodId, qty) => playtestHandlersRef.current.handleSell(goodId, qty),
      buyShip: (shipId) => playtestHandlersRef.current.handleBuyShip(shipId),
      repair: (points) => playtestHandlersRef.current.handleRepair(points),
      buySupply: (kind, qty) => playtestHandlersRef.current.handleBuySupply(kind, qty),
      adjustCrew: (delta) => playtestHandlersRef.current.handleAdjustCrew(delta),
      rest: () => playtestHandlersRef.current.handleRest(),
      setSail: () => playtestHandlersRef.current.handleSetSail(),
      sailToPort: (portId) => playtestHandlersRef.current.handlePlotPort(portId),
      sailToPoint: (worldX, worldY) =>
        playtestHandlersRef.current.handlePlotSeaPoint(worldX, worldY),
      clearRoute: () => playtestHandlersRef.current.handleClearRoute(),
      dock: () => sceneRef.current?.tryDockNearest(),
      setSpeed: (scale) => playtestHandlersRef.current.handleSpeedChange(scale),
      recordNote: (category, sentiment, text) => {
        session.syncExternalState(latestStateRef.current);
        return session.recordNote(category, sentiment, text);
      },
      getNotes: () => session.getNotes(),
      getReport: () => {
        session.syncExternalState(latestStateRef.current);
        return session.getReport();
      },
    });

    return () => {
      playtestSessionRef.current = null;
      unmount();
    };
  }, [data, playtestConfig]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1c2c]">
      {/* Live Phaser 3 Mediterranean Canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {/* Title overlay */}
      {showTitle && (
        <TitleOverlay
          data={data}
          hasSave={hasSave}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
        />
      )}

      {/* Active HUD */}
      {!showTitle && (
        <VoyageHud
          state={gameState}
          data={data}
          speedScale={speedScale}
          muted={muted}
          highlightedPortId={highlightedPortId}
          activeRoute={activeRoute}
          cameraFollowing={cameraFollowing}
          onSpeedChange={handleSpeedChange}
          onToggleMute={handleToggleMute}
          onOpenDiplomacy={() => setShowDiplomacyModal(true)}
          onOpenSaveModal={() => setShowSaveModal(true)}
          onOpenHelp={() => setShowHelpModal(true)}
          onDockNearest={() => sceneRef.current?.tryDockNearest()}
          onPlotPort={handlePlotPort}
          onPlotSeaPoint={handlePlotSeaPoint}
          onClearRoute={handleClearRoute}
          onFocusShip={handleFocusShip}
          onAdjustZoom={handleAdjustZoom}
          onReopenPort={() => setPortModalOpen(true)}
        />
      )}

      {/* Onboarding Tutorial Checklist (non-intrusive, collapsible, dismissible) */}
      {!showTitle && !tutorialDismissed && !(portModalOpen && gameState.status.kind === 'docked') && (
        <TutorialChecklist
          state={gameState}
          data={data}
          isDocked={gameState.status.kind === 'docked'}
          onOpenPortTab={(tab) => {
            setActiveTab(tab);
            setPortModalOpen(true);
          }}
          onDismiss={handleDismissTutorial}
        />
      )}

      {/* Port Overlay */}
      {!showTitle && portModalOpen && gameState.status.kind === 'docked' && (
        <PortOverlay
          state={gameState}
          data={data}
          portId={gameState.status.portId}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onBuy={handleBuy}
          onSell={handleSell}
          onRepair={handleRepair}
          onBuyShip={handleBuyShip}
          onRefitCabins={handleRefitCabins}
          onBuySupply={handleBuySupply}
          onAdjustCrew={handleAdjustCrew}
          onRest={handleRest}
          onHireOfficer={handleHireOfficer}
          onDismissOfficer={handleDismissOfficer}
          onAcceptQuest={handleAcceptQuest}
          onAbandonQuest={handleAbandonQuest}
          onSetFalseFlag={handleSetFalseFlag}
          onSignMarque={handleSignMarque}
          onResignMarque={handleResignMarque}
          onPardon={handlePardon}
          onRunBlockade={handleRunBlockade}
          onAssistSiege={handleAssistSiege}
          onHighlightPort={handleHighlightPort}
          onSailToPort={handleSailToPortFromLedger}
          onPeekMap={() => setPortModalOpen(false)}
          onSetSail={handleSetSail}
        />
      )}

      {/* Modals */}
      {showSaveModal && (
        <SaveLoadModal
          state={gameState}
          data={data}
          onLoadState={handleLoadState}
          onClose={() => setShowSaveModal(false)}
        />
      )}
      {showHelpModal && <HelpCreditsModal onClose={() => setShowHelpModal(false)} />}
      {showDiplomacyModal && (
        <DiplomacyModal
          state={gameState}
          data={data}
          onSetFalseFlag={handleSetFalseFlag}
          onClose={() => setShowDiplomacyModal(false)}
        />
      )}

      {/* NPC Encounter Modal */}
      {encounterFleet && !activeBattle && (
        <EncounterModal
          state={gameState}
          data={data}
          fleet={encounterFleet}
          onEngage={handleStartBattle}
          onAvoid={handleAvoidEncounter}
        />
      )}

      {/* Turn-Based Tactical Naval Battle Modal */}
      {activeBattle && (
        <BattleModal
          battle={activeBattle}
          data={data}
          onAction={handleBattleAction}
          onFinish={handleFinishBattle}
        />
      )}

      {/* Subtle indicator when ?playtest=1 mode is active */}
      {playtestConfig.enabled && (
        <div
          className="fixed bottom-11 right-3 z-50 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-[#0d3b3e]/90 text-[#b7f3ec] border border-[#5ec2b7]/70 pointer-events-none select-none shadow"
          title={`Playtest bridge active (${playtestConfig.visibility})`}
        >
          PLAYTEST · {playtestConfig.visibility}
        </div>
      )}

      {/* Floating toast notification */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full text-xs font-bold shadow-xl border pointer-events-none transition ${
            toast.tone === 'gold'
              ? 'bg-[#2a1f0a]/95 text-[#ffe18c] border-[#e9c46a]'
              : toast.tone === 'warning'
                ? 'bg-[#3d1414]/95 text-[#ffb4ae] border-[#e06c64]'
                : 'bg-[#0e2236]/95 text-[#e9f2f7] border-[#c89f52]/70'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
