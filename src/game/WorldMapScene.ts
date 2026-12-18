import Phaser from 'phaser';
import {
  advanceRouteGuidance,
  advanceSailingStep,
  checkFalseFlagDetection,
  computePortRisk,
  computeRouteDistance,
  distance,
  dockAtPort,
  findHostileEncounter,
  findNearestNavigablePoint,
  findPortNearPoint,
  getActiveBlockadeForPort,
  getPlayerRelation,
  getPortOwnerId,
  getVisibleNpcFleets,
  isShipBlocked,
  planSeaRoute,
  WORLD_CONSTANTS,
} from '../core/index.ts';
import type {
  GameState,
  NpcFleetId,
  NpcFleetState,
  PortDef,
  PortId,
  RoutePoint,
  ShipId,
  SpeedScale,
  StaticGameData,
} from '../core/index.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { buildMediterraneanMapCanvas, buildNpcShipSpriteCanvas, buildShipSpriteCanvas } from './mapTexture.ts';

export interface ActiveRouteSnapshot {
  readonly points: readonly RoutePoint[];
  readonly targetPortId: PortId | null;
  readonly targetPortName: string | null;
  readonly remainingDistance: number;
}

export interface SceneCallbacks {
  readonly onStateUpdate: (state: GameState) => void;
  readonly onDock: (state: GameState, portId: PortId) => void;
  readonly onRescue: (state: GameState, portId: PortId) => void;
  readonly onToast: (text: string, tone: 'info' | 'gold' | 'warning') => void;
  readonly onRouteChange?: (route: ActiveRouteSnapshot | null) => void;
  readonly onCameraFollowChange?: (following: boolean) => void;
  readonly onEncounter?: (state: GameState, fleet: NpcFleetState) => void;
}

interface WindStreak {
  x: number;
  y: number;
  len: number;
  speedMul: number;
  alpha: number;
}

interface WakeDot {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  radius: number;
}

interface ClickRipple {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: number;
  isCross: boolean;
}

interface DragState {
  startScreenX: number;
  startScreenY: number;
  lastScreenX: number;
  lastScreenY: number;
  button: number;
  isDragging: boolean;
}

interface ActiveRoute {
  points: RoutePoint[];
  targetPortId: PortId | null;
}

const DRAG_THRESHOLD_PX = 6;
const PORT_CLICK_RADIUS = 28;
const INTERMEDIATE_WP_RADIUS = 16;

export class WorldMapScene extends Phaser.Scene {
  private readonly dataRef: StaticGameData;
  private readonly callbacks: SceneCallbacks;
  private currentState: GameState;
  private speedScale: SpeedScale = 1;
  private highlightedPortId: PortId | null = null;
  private titleMode = true;
  private interactionPaused = false;
  private cameraFollowing = true;

  private shipSprite!: Phaser.GameObjects.Image;
  private activeShipTextureId: ShipId | null = null;
  private npcSprites = new Map<NpcFleetId, Phaser.GameObjects.Image>();
  private npcLabels = new Map<NpcFleetId, Phaser.GameObjects.Text>();
  private hoverNpc: NpcFleetState | null = null;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private windGraphics!: Phaser.GameObjects.Graphics;
  private portRingGraphics!: Phaser.GameObjects.Graphics;
  private routeGraphics!: Phaser.GameObjects.Graphics;
  private hoverTooltip!: Phaser.GameObjects.Text;
  private portLabels = new Map<PortId, Phaser.GameObjects.Text>();

  private activeRoute: ActiveRoute | null = null;
  private dragState: DragState | null = null;
  private hoverWorldPt: RoutePoint | null = null;
  private hoverPort: PortDef | null = null;
  private hoverSnappedPt: RoutePoint | null = null;
  private hoverLandBlocked = false;

  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    e: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    plus: Phaser.Input.Keyboard.Key;
    minus: Phaser.Input.Keyboard.Key;
  } | null = null;

  private windStreaks: WindStreak[] = [];
  private wakeTrail: WakeDot[] = [];
  private clickRipples: ClickRipple[] = [];
  private wakeTimer = 0;
  private uiSyncTimer = 0;
  private lastBumpSoundTime = 0;
  private lastFlagCheckTime = 0;
  private lastCameraZoom = 1.05;
  private titlePanPhase = 0;
  private elapsedTime = 0;

  constructor(
    dataRef: StaticGameData,
    initialState: GameState,
    callbacks: SceneCallbacks,
  ) {
    super({ key: 'WorldMapScene' });
    this.dataRef = dataRef;
    this.currentState = initialState;
    this.callbacks = callbacks;
  }

  public syncExternalState(nextState: GameState): void {
    const prevStatus = this.currentState.status.kind;
    this.currentState = nextState;
    if (this.shipSprite) {
      this.ensureShipTexture(nextState.ship.shipId);
      this.shipSprite.setPosition(nextState.ship.x, nextState.ship.y);
      this.shipSprite.setRotation(nextState.ship.headingRad);
    }
    if (prevStatus !== nextState.status.kind) {
      this.clearRouteInternal();
    }
  }

  public setSpeedScale(scale: SpeedScale): void {
    this.speedScale = scale;
  }

  public setTitleMode(active: boolean): void {
    this.titleMode = active;
    if (!active && this.cameras?.main) {
      this.cameras.main.setZoom(this.lastCameraZoom);
      this.enableCameraFollow();
    }
  }

  public setInteractionPaused(paused: boolean): void {
    this.interactionPaused = paused;
  }

  public setHighlightedPort(portId: PortId | null): void {
    this.highlightedPortId = portId;
  }

  public adjustZoom(delta: number): void {
    if (!this.cameras?.main) return;
    const next = Phaser.Math.Clamp(this.cameras.main.zoom + delta, 0.42, 2.0);
    this.lastCameraZoom = next;
    this.cameras.main.setZoom(next);
  }

  public focusShip(): void {
    if (!this.cameras?.main || !this.shipSprite) return;
    this.enableCameraFollow();
  }

  public clearRoute(): void {
    if (!this.activeRoute) return;
    this.clearRouteInternal();
  }

  public tryDockNearest(): void {
    if (this.currentState.status.kind !== 'sailing') return;
    const portId = this.currentState.status.canDockPortId;
    if (!portId) return;
    const res = dockAtPort(this.currentState, this.dataRef, portId);
    if (res.ok) {
      this.currentState = res.value;
      this.clearRouteInternal();
      soundEngine.play('bell');
      this.callbacks.onDock(res.value, portId);
    } else if (res.error === 'PORT_HOSTILE') {
      soundEngine.play('alert');
      this.callbacks.onToast(
        '적대 항구라 입항이 거부되었습니다! 위장 깃발·무법항(튀니스)/자유항(라구사)·사면을 이용하세요.',
        'warning',
      );
    }
  }

  public sailTowardPort(portId: PortId): void {
    if (this.currentState.status.kind !== 'sailing') return;
    const port = this.dataRef.portsById.get(portId);
    if (!port) return;

    if (this.currentState.status.canDockPortId === portId) {
      this.tryDockNearest();
      return;
    }

    const res = planSeaRoute(
      this.currentState.ship.x,
      this.currentState.ship.y,
      port.x,
      port.y,
      this.dataRef,
      { targetPortId: portId },
    );
    if (!res.ok) {
      soundEngine.play('bump');
      this.callbacks.onToast(`${port.name}(으)로 이어지는 해상 항로를 찾지 못했습니다.`, 'warning');
      return;
    }

    this.activeRoute = {
      points: [...res.value.points],
      targetPortId: portId,
    };
    this.spawnRipple(port.x, port.y, 0xf6d784, false);
    soundEngine.play('click');
    this.emitRouteChange();

    const pausedHint = this.speedScale === 0 ? ' (현재 정지 중 — 1x/2x 선택)' : '';
    this.callbacks.onToast(`${port.name}(으)로 자동 항해 침로를 설정했습니다.${pausedHint}`, 'info');
  }

  public sailToPoint(worldX: number, worldY: number): void {
    if (this.currentState.status.kind !== 'sailing') return;
    const nearPort = findPortNearPoint(worldX, worldY, this.dataRef, PORT_CLICK_RADIUS);
    if (nearPort) {
      this.sailTowardPort(nearPort.id);
      return;
    }

    const res = planSeaRoute(
      this.currentState.ship.x,
      this.currentState.ship.y,
      worldX,
      worldY,
      this.dataRef,
      { snapFromLand: true },
    );
    if (!res.ok) {
      this.spawnRipple(worldX, worldY, 0xe06c64, true);
      soundEngine.play('bump');
      this.callbacks.onToast('육지입니다. 바다 지점이나 항구를 클릭해 주세요.', 'warning');
      return;
    }

    const dest = res.value.points[res.value.points.length - 1];
    this.activeRoute = {
      points: [...res.value.points],
      targetPortId: null,
    };
    if (dest) this.spawnRipple(dest.x, dest.y, 0xf6d784, false);
    soundEngine.play('click');
    this.emitRouteChange();

    if (res.value.snappedFromLand) {
      this.callbacks.onToast('해안과 가까운 인근 해역으로 침로를 보정했습니다.', 'info');
    } else if (this.speedScale === 0) {
      this.callbacks.onToast('침로를 설정했습니다. (현재 정지 중 — 1x/2x 선택)', 'info');
    } else {
      this.callbacks.onToast('지정 해역으로 침로를 설정했습니다.', 'info');
    }
  }

  private enableCameraFollow(): void {
    if (!this.cameras?.main || !this.shipSprite) return;
    this.cameras.main.startFollow(this.shipSprite, true, 0.08, 0.08);
    if (!this.cameraFollowing) {
      this.cameraFollowing = true;
      this.callbacks.onCameraFollowChange?.(true);
    }
  }

  private disableCameraFollow(): void {
    if (!this.cameras?.main) return;
    this.cameras.main.stopFollow();
    if (this.cameraFollowing) {
      this.cameraFollowing = false;
      this.callbacks.onCameraFollowChange?.(false);
    }
  }

  private clearRouteInternal(): void {
    this.activeRoute = null;
    this.callbacks.onRouteChange?.(null);
  }

  private emitRouteChange(): void {
    if (!this.activeRoute || this.activeRoute.points.length === 0) {
      this.callbacks.onRouteChange?.(null);
      return;
    }
    const targetPort = this.activeRoute.targetPortId
      ? this.dataRef.portsById.get(this.activeRoute.targetPortId) ?? null
      : null;
    this.callbacks.onRouteChange?.({
      points: [...this.activeRoute.points],
      targetPortId: this.activeRoute.targetPortId,
      targetPortName: targetPort?.name ?? null,
      remainingDistance: Math.round(
        computeRouteDistance(
          this.currentState.ship.x,
          this.currentState.ship.y,
          this.activeRoute.points,
        ),
      ),
    });
  }

  private spawnRipple(x: number, y: number, color: number, isCross: boolean): void {
    this.clickRipples.push({
      x,
      y,
      life: isCross ? 0.85 : 0.7,
      maxLife: isCross ? 0.85 : 0.7,
      color,
      isCross,
    });
    if (this.clickRipples.length > 10) this.clickRipples.shift();
  }

  private findPortAtLabelOrPoint(worldX: number, worldY: number): PortDef | null {
    const near = findPortNearPoint(worldX, worldY, this.dataRef, PORT_CLICK_RADIUS);
    if (near) return near;
    for (const [portId, label] of this.portLabels) {
      if (label.getBounds().contains(worldX, worldY)) {
        return this.dataRef.portsById.get(portId) ?? null;
      }
    }
    return null;
  }

  private findNpcNearPoint(worldX: number, worldY: number): NpcFleetState | null {
    const visible = getVisibleNpcFleets(
      this.currentState.npcFleets,
      this.currentState.ship.x,
      this.currentState.ship.y,
    );
    let best: NpcFleetState | null = null;
    let bestDist = 26;
    for (const f of visible) {
      const d = distance(worldX, worldY, f.x, f.y);
      if (d <= bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }

  private handleChartClick(worldX: number, worldY: number): void {
    soundEngine.unlock();
    const hitNpc = this.findNpcNearPoint(worldX, worldY);
    if (hitNpc && this.currentState.status.kind === 'sailing') {
      const d = distance(this.currentState.ship.x, this.currentState.ship.y, hitNpc.x, hitNpc.y);
      if (d <= 85) {
        this.clearRouteInternal();
        soundEngine.play('alert');
        this.callbacks.onEncounter?.(this.currentState, hitNpc);
        return;
      }
      this.sailToPoint(hitNpc.x, hitNpc.y);
      return;
    }
    const hitPort = this.findPortAtLabelOrPoint(worldX, worldY);
    if (hitPort) {
      this.sailTowardPort(hitPort.id);
    } else {
      this.sailToPoint(worldX, worldY);
    }
  }

  public create(): void {
    const { worldWidth, worldHeight } = this.dataRef.geometry;
    this.input.mouse?.disableContextMenu();

    // Generate cartographic chart texture once.
    const mapCanvas = buildMediterraneanMapCanvas(this.dataRef);
    this.textures.addCanvas('mediterranean_chart', mapCanvas);
    this.add.image(0, 0, 'mediterranean_chart').setOrigin(0, 0);

    // Generate ship textures for all 5 classes at unified scale.
    for (const ship of this.dataRef.ships) {
      const shipCanvas = buildShipSpriteCanvas(ship.id);
      this.textures.addCanvas(`ship_${ship.id}`, shipCanvas);
    }
    // Generate unified NPC fleet textures.
    for (const kind of ['merchant', 'navy', 'privateer', 'pirate', 'named_pirate', 'rival'] as const) {
      this.textures.addCanvas(`npc_${kind}`, buildNpcShipSpriteCanvas(kind));
    }

    // Wind streaks pool drifting across the Mediterranean.
    this.windStreaks = Array.from({ length: 58 }, (_, i) => ({
      x: (i * 197) % worldWidth,
      y: (i * 113 + 47) % worldHeight,
      len: 18 + (i % 4) * 9,
      speedMul: 0.75 + (i % 5) * 0.14,
      alpha: 0.08 + (i % 3) * 0.045,
    }));

    this.windGraphics = this.add.graphics();
    this.routeGraphics = this.add.graphics().setDepth(8);
    this.portRingGraphics = this.add.graphics().setDepth(10);
    this.fxGraphics = this.add.graphics().setDepth(15);

    // Render vintage port labels (clicks handled via unified drag-safe pointerup).
    for (const port of this.dataRef.ports) {
      const placement = port.labelPlacement ?? 'top';
      const offsetX = placement === 'left' ? -24 : placement === 'right' ? 24 : 0;
      const offsetY = placement === 'bottom' ? 22 : placement === 'top' ? -22 : 0;
      const label = this.add
        .text(port.x + offsetX, port.y + offsetY, port.name, {
          fontFamily: '"Noto Serif KR", "Noto Sans KR", serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f7ecd3',
          stroke: '#102437',
          strokeThickness: 3.5,
        })
        .setOrigin(0.5)
        .setDepth(12);
      this.portLabels.set(port.id, label);
    }

    // Hover tooltip rendered cleanly above ships & ports.
    this.hoverTooltip = this.add
      .text(0, 0, '', {
        fontFamily: '"Noto Sans KR", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fff4d4',
        backgroundColor: 'rgba(10, 25, 40, 0.9)',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(35)
      .setVisible(false);

    // Player flagship sprite.
    this.shipSprite = this.add
      .image(
        this.currentState.ship.x,
        this.currentState.ship.y,
        `ship_${this.currentState.ship.shipId}`,
      )
      .setDepth(20);
    this.activeShipTextureId = this.currentState.ship.shipId;
    this.shipSprite.setRotation(this.currentState.ship.headingRad);

    // Camera setup clamped to the chart bounds.
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldWidth, worldHeight);
    cam.setZoom(this.lastCameraZoom);
    if (this.titleMode) {
      cam.centerOn(780, 420);
      cam.setZoom(0.88);
    } else {
      this.enableCameraFollow();
    }

    // Unified pointer handling: short left-click plots course/docks; drag pans camera.
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.titleMode) return;
      if (pointer.event.target !== this.game.canvas) return;
      this.dragState = {
        startScreenX: pointer.x,
        startScreenY: pointer.y,
        lastScreenX: pointer.x,
        lastScreenY: pointer.y,
        button: pointer.button,
        isDragging: false,
      };
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.titleMode) {
        this.hoverPort = null;
        this.hoverWorldPt = null;
        this.hoverTooltip.setVisible(false);
        return;
      }

      if (this.dragState) {
        const totalDist = distance(
          this.dragState.startScreenX,
          this.dragState.startScreenY,
          pointer.x,
          pointer.y,
        );
        const wantsPan =
          this.dragState.button === 1 ||
          this.dragState.button === 2 ||
          totalDist > DRAG_THRESHOLD_PX;

        if (wantsPan) {
          this.dragState.isDragging = true;
          this.disableCameraFollow();
          const dx = (pointer.x - this.dragState.lastScreenX) / cam.zoom;
          const dy = (pointer.y - this.dragState.lastScreenY) / cam.zoom;
          cam.scrollX -= dx;
          cam.scrollY -= dy;
          this.input.setDefaultCursor('grabbing');
        }
        this.dragState.lastScreenX = pointer.x;
        this.dragState.lastScreenY = pointer.y;
      }

      const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
      this.hoverWorldPt = { x: worldPt.x, y: worldPt.y };

      if (this.currentState.status.kind === 'sailing' && !this.dragState?.isDragging) {
        this.hoverNpc = this.findNpcNearPoint(worldPt.x, worldPt.y);
        this.hoverPort = this.hoverNpc ? null : this.findPortAtLabelOrPoint(worldPt.x, worldPt.y);
        if (this.hoverPort || this.hoverNpc) {
          this.hoverLandBlocked = false;
          this.hoverSnappedPt = null;
          this.input.setDefaultCursor('pointer');
        } else {
          const blocked = isShipBlocked(
            worldPt.x,
            worldPt.y,
            WORLD_CONSTANTS.SHIP_COLLISION_RADIUS,
            this.dataRef.geometry,
          );
          if (blocked) {
            const snapped = findNearestNavigablePoint(
              worldPt.x,
              worldPt.y,
              this.dataRef.geometry,
            );
            this.hoverSnappedPt = snapped;
            this.hoverLandBlocked = snapped === null;
            this.input.setDefaultCursor(snapped ? 'crosshair' : 'default');
          } else {
            this.hoverSnappedPt = null;
            this.hoverLandBlocked = false;
            this.input.setDefaultCursor('crosshair');
          }
        }
      } else if (!this.dragState?.isDragging) {
        this.hoverPort = null;
        this.hoverSnappedPt = null;
        this.hoverLandBlocked = false;
        this.input.setDefaultCursor('grab');
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const ds = this.dragState;
      this.dragState = null;
      if (!ds || this.titleMode) return;

      if (!ds.isDragging && ds.button === 0 && this.currentState.status.kind === 'sailing') {
        if (pointer.event.target === this.game.canvas) {
          const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
          this.handleChartClick(worldPt.x, worldPt.y);
        }
      }
      this.input.setDefaultCursor(
        this.currentState.status.kind === 'sailing' ? (this.hoverPort ? 'pointer' : 'crosshair') : 'grab',
      );
    });

    this.input.on('gameout', () => {
      this.hoverWorldPt = null;
      this.hoverPort = null;
      this.hoverSnappedPt = null;
      this.hoverTooltip.setVisible(false);
    });

    // Mouse wheel zoom.
    this.input.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
        if (this.titleMode) return;
        this.adjustZoom(dy > 0 ? -0.1 : 0.1);
      },
    );

    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.wasd = {
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        e: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
        space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        plus: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.PLUS),
        minus: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.MINUS),
      };
    }
  }

  private ensureShipTexture(shipId: ShipId): void {
    if (this.activeShipTextureId === shipId) return;
    this.activeShipTextureId = shipId;
    this.shipSprite.setTexture(`ship_${shipId}`);
  }

  public override update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.08);
    this.elapsedTime += dt;

    // Gentle living Mediterranean camera pan while on the title screen.
    if (this.titleMode) {
      this.titlePanPhase += dt * 0.1;
      const cx = 860 + Math.sin(this.titlePanPhase) * 240;
      const cy = 440 + Math.cos(this.titlePanPhase * 0.7) * 90;
      this.cameras.main.centerOn(cx, cy);
      this.drawWindStreaks(dt);
      this.drawPortMarkers();
      return;
    }

    // Handle keyboard zoom shortcuts.
    if (this.wasd) {
      if (Phaser.Input.Keyboard.JustDown(this.wasd.plus)) this.adjustZoom(0.14);
      if (Phaser.Input.Keyboard.JustDown(this.wasd.minus)) this.adjustZoom(-0.14);
    }

    // Dock shortcut when sailing near a port.
    if (
      this.currentState.status.kind === 'sailing' &&
      this.currentState.status.canDockPortId &&
      this.wasd &&
      (Phaser.Input.Keyboard.JustDown(this.wasd.space) ||
        Phaser.Input.Keyboard.JustDown(this.wasd.e))
    ) {
      this.tryDockNearest();
    }

    // Compute steering vector from keyboard (overrides route) or active waypoint route.
    let desiredHeadingRad: number | null = null;
    let throttle = 0;

    if (this.currentState.status.kind === 'sailing') {
      let mx = 0;
      let my = 0;
      if (this.cursors?.left.isDown || this.wasd?.a.isDown) mx -= 1;
      if (this.cursors?.right.isDown || this.wasd?.d.isDown) mx += 1;
      if (this.cursors?.up.isDown || this.wasd?.w.isDown) my -= 1;
      if (this.cursors?.down.isDown || this.wasd?.s.isDown) my += 1;

      if (mx !== 0 || my !== 0) {
        soundEngine.unlock();
        desiredHeadingRad = Math.atan2(my, mx);
        throttle = 1;
        this.enableCameraFollow();
        this.clearRouteInternal();
      } else if (this.activeRoute && this.activeRoute.points.length > 0) {
        const guidance = advanceRouteGuidance(
          this.currentState.ship.x,
          this.currentState.ship.y,
          this.activeRoute.points,
          this.activeRoute.targetPortId,
          this.dataRef,
          {
            intermediateRadius: INTERMEDIATE_WP_RADIUS,
            dockApproachSlowdown: true,
          },
        );
        if (guidance.arrivedPortId) {
          const dockId = guidance.arrivedPortId;
          this.clearRouteInternal();
          const res = dockAtPort(this.currentState, this.dataRef, dockId);
          if (res.ok) {
            this.currentState = res.value;
            soundEngine.play('bell');
            this.callbacks.onDock(res.value, dockId);
          } else if (res.error === 'PORT_HOSTILE') {
            soundEngine.play('alert');
            this.callbacks.onToast(
              '적대 항구라 입항이 거부되었습니다! 위장 깃발·무법항(튀니스)·사면을 이용하세요.',
              'warning',
            );
          }
        } else if (guidance.reachedOpenPoint) {
          this.clearRouteInternal();
        } else {
          this.activeRoute.points = guidance.nextPoints;
          desiredHeadingRad = guidance.desiredHeadingRad;
          throttle = guidance.throttle;
        }
      }

      const step = this.interactionPaused
        ? { state: this.currentState, dayAdvanced: false, collidedLand: false, rescuedToPortId: null, windSpeedFactor: 1 }
        : advanceSailingStep(this.currentState, this.dataRef, {
            dtSeconds: dt,
            speedScale: this.speedScale,
            desiredHeadingRad,
            throttle,
          });

      this.currentState = step.state;
      this.ensureShipTexture(this.currentState.ship.shipId);
      this.shipSprite.setPosition(this.currentState.ship.x, this.currentState.ship.y);
      this.shipSprite.setRotation(this.currentState.ship.headingRad);

      if (step.collidedLand && this.elapsedTime - this.lastBumpSoundTime > 0.7) {
        this.lastBumpSoundTime = this.elapsedTime;
        soundEngine.play('bump');
      }

      if (step.rescuedToPortId) {
        this.clearRouteInternal();
        soundEngine.play('alert');
        this.callbacks.onRescue(step.state, step.rescuedToPortId);
      } else if (!this.interactionPaused && this.speedScale > 0) {
        // Check false-flag detection near navy patrol fleets once every 1.8s.
        if (
          this.currentState.diplomacy.falseFlagFactionId &&
          this.elapsedTime - this.lastFlagCheckTime >= 1.8
        ) {
          for (const f of this.currentState.npcFleets) {
            if (f.kind !== 'navy') continue;
            if (
              distance(this.currentState.ship.x, this.currentState.ship.y, f.x, f.y) <=
              WORLD_CONSTANTS.FALSE_FLAG_DETECT_RADIUS
            ) {
              this.lastFlagCheckTime = this.elapsedTime;
              const det = checkFalseFlagDetection(this.currentState, f);
              this.currentState = {
                ...this.currentState,
                rngState: det.rngState,
                diplomacy: det.diplomacy,
              };
              if (det.detected) {
                soundEngine.play('alert');
                const fn = this.dataRef.factionsById.get(f.factionId)?.shortName ?? '해군';
                this.currentState = {
                  ...this.currentState,
                  recentLog: [
                    {
                      id: this.currentState.nextLogId,
                      day: this.currentState.day,
                      text: `${fn} 해군에게 위장 깃발이 발각되었습니다! (평판 -10, 현상금 +150)`,
                      tone: 'warning' as const,
                    },
                    ...this.currentState.recentLog,
                  ].slice(0, 20),
                  nextLogId: this.currentState.nextLogId + 1,
                };
                this.callbacks.onToast(
                  `${fn} 해군에게 위장 깃발이 발각되었습니다! (현상금 +150)`,
                  'warning',
                );
              }
              break;
            }
          }
        }

        // Harbor safe zone: avoid instant hostile ambushes right outside the harbor entrance.
        const inHarborSafeZone = this.dataRef.ports.some(
          (p) => distance(this.currentState.ship.x, this.currentState.ship.y, p.x, p.y) <= WORLD_CONSTANTS.DOCK_RADIUS + 46,
        );
        const hostile = inHarborSafeZone
          ? null
          : findHostileEncounter(
              this.currentState.npcFleets,
              this.currentState.ship.x,
              this.currentState.ship.y,
              this.currentState.day,
              WORLD_CONSTANTS.NPC_ENCOUNTER_RADIUS,
              this.currentState.diplomacy,
            );
        if (hostile) {
          this.clearRouteInternal();
          soundEngine.play('alert');
          this.callbacks.onEncounter?.(this.currentState, hostile);
        }
      }

      // Emit foam wake dots while moving.
      if (throttle > 0 && this.speedScale > 0) {
        this.wakeTimer += dt * this.speedScale;
        if (this.wakeTimer >= 0.14) {
          this.wakeTimer = 0;
          const sternX =
            this.currentState.ship.x - Math.cos(this.currentState.ship.headingRad) * 14;
          const sternY =
            this.currentState.ship.y - Math.sin(this.currentState.ship.headingRad) * 14;
          this.wakeTrail.push({
            x: sternX,
            y: sternY,
            life: 1.4,
            maxLife: 1.4,
            radius: 3.5,
          });
          if (this.wakeTrail.length > 42) this.wakeTrail.shift();
        }
      }

      this.uiSyncTimer += dt;
      if (step.dayAdvanced || this.uiSyncTimer >= 0.12) {
        this.uiSyncTimer = 0;
        this.callbacks.onStateUpdate(this.currentState);
        if (this.activeRoute) this.emitRouteChange();
      }
    }

    this.drawWindStreaks(dt);
    this.drawRouteOverlay();
    this.drawPortMarkers();
    this.syncNpcSprites();
    this.drawEffects(dt);
    this.updateHoverTooltip();
  }

  private syncNpcSprites(): void {
    const visible = getVisibleNpcFleets(
      this.currentState.npcFleets,
      this.currentState.ship.x,
      this.currentState.ship.y,
    );
    const activeIds = new Set<NpcFleetId>();

    for (const f of visible) {
      activeIds.add(f.id);
      let sprite = this.npcSprites.get(f.id);
      if (!sprite) {
        sprite = this.add.image(f.x, f.y, `npc_${f.kind}`).setDepth(18);
        this.npcSprites.set(f.id, sprite);
      }
      sprite.setPosition(f.x, f.y).setRotation(f.headingRad).setVisible(true);

      let label = this.npcLabels.get(f.id);
      const isQuestTarget = this.currentState.quests.some(
        (q) => q.status === 'active' && q.targetFleetId === f.id,
      );
      const showLabel =
        isQuestTarget ||
        f.kind === 'named_pirate' ||
        f.kind === 'rival' ||
        f.kind === 'navy' ||
        f.kind === 'privateer' ||
        this.hoverNpc?.id === f.id;
      if (showLabel) {
        const labelColor = isQuestTarget
          ? '#ffe57f'
          : f.kind === 'merchant'
            ? '#a8f0ea'
            : f.kind === 'navy'
              ? '#93c5fd'
              : f.kind === 'privateer'
                ? '#fdba74'
                : f.kind === 'named_pirate'
                  ? '#ffd97d'
                  : f.kind === 'rival'
                    ? '#e9d5ff'
                    : '#ff9e9e';
        const labelText = isQuestTarget
          ? `◎ ${f.captainName}`
          : f.kind === 'named_pirate'
            ? `★ ${f.captainName}`
            : f.kind === 'rival'
              ? `♛ ${f.captainName}`
              : f.name;
        if (!label) {
          label = this.add
            .text(f.x, f.y - 22, labelText, {
              fontFamily: '"Noto Sans KR", sans-serif',
              fontSize: '10px',
              fontStyle: 'bold',
              color: labelColor,
              stroke: '#0b1c2c',
              strokeThickness: 3,
            })
            .setOrigin(0.5)
            .setDepth(19);
          this.npcLabels.set(f.id, label);
        }
        label.setText(labelText).setColor(labelColor).setPosition(f.x, f.y - 20).setVisible(true);
      } else if (label) {
        label.setVisible(false);
      }
    }

    for (const [id, sprite] of this.npcSprites) {
      if (!activeIds.has(id)) {
        sprite.destroy();
        this.npcSprites.delete(id);
      }
    }
    for (const [id, label] of this.npcLabels) {
      if (!activeIds.has(id)) {
        label.destroy();
        this.npcLabels.delete(id);
      }
    }
  }

  private drawWindStreaks(dt: number): void {
    const { worldWidth, worldHeight } = this.dataRef.geometry;
    const wind = this.currentState.wind;
    const vx = Math.cos(wind.angleRad) * (42 * wind.strength);
    const vy = Math.sin(wind.angleRad) * (42 * wind.strength);

    const g = this.windGraphics;
    g.clear();
    for (const s of this.windStreaks) {
      s.x += vx * s.speedMul * dt;
      s.y += vy * s.speedMul * dt;
      if (s.x < -30) s.x += worldWidth + 60;
      if (s.x > worldWidth + 30) s.x -= worldWidth + 60;
      if (s.y < -30) s.y += worldHeight + 60;
      if (s.y > worldHeight + 30) s.y -= worldHeight + 60;

      const ex = s.x + Math.cos(wind.angleRad) * s.len * wind.strength;
      const ey = s.y + Math.sin(wind.angleRad) * s.len * wind.strength;
      g.lineStyle(1.4, 0xdaf2f7, s.alpha);
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(ex, ey);
      g.strokePath();
    }
  }

  private drawDashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dashLen: number,
    gapLen: number,
  ): void {
    const segDist = distance(x1, y1, x2, y2);
    if (segDist <= 1) return;
    const ux = (x2 - x1) / segDist;
    const uy = (y2 - y1) / segDist;
    let cursor = 0;
    while (cursor < segDist) {
      const end = Math.min(cursor + dashLen, segDist);
      g.beginPath();
      g.moveTo(x1 + ux * cursor, y1 + uy * cursor);
      g.lineTo(x1 + ux * end, y1 + uy * end);
      g.strokePath();
      cursor += dashLen + gapLen;
    }
  }

  private drawRouteOverlay(): void {
    const g = this.routeGraphics;
    g.clear();
    if (!this.activeRoute || this.activeRoute.points.length === 0) return;
    if (this.currentState.status.kind !== 'sailing') return;

    const pts = this.activeRoute.points;
    let cx = this.currentState.ship.x;
    let cy = this.currentState.ship.y;

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (!pt) continue;
      // Dark cartographic ink backing + warm brass dashed course line.
      g.lineStyle(4, 0x0b1c2c, 0.35);
      this.drawDashedLine(g, cx, cy, pt.x, pt.y, 10, 7);
      g.lineStyle(2.1, 0xf6d784, 0.9);
      this.drawDashedLine(g, cx, cy, pt.x, pt.y, 10, 7);

      if (i < pts.length - 1) {
        g.fillStyle(0x102437, 0.85);
        g.fillCircle(pt.x, pt.y, 4);
        g.fillStyle(0xf6d784, 0.92);
        g.fillCircle(pt.x, pt.y, 2.2);
      }
      cx = pt.x;
      cy = pt.y;
    }

    const dest = pts[pts.length - 1];
    if (!dest) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5);

    if (this.activeRoute.targetPortId) {
      g.lineStyle(2.2, 0xffd166, 0.7 + pulse * 0.3);
      g.strokeCircle(dest.x, dest.y, 16 + pulse * 7);
    } else {
      // Compass crosshair beacon for open-water destination.
      const r = 8 + pulse * 4;
      g.lineStyle(2, 0xf6d784, 0.9);
      g.strokeCircle(dest.x, dest.y, r);
      g.beginPath();
      g.moveTo(dest.x - r - 4, dest.y);
      g.lineTo(dest.x - r + 3, dest.y);
      g.moveTo(dest.x + r - 3, dest.y);
      g.lineTo(dest.x + r + 4, dest.y);
      g.moveTo(dest.x, dest.y - r - 4);
      g.lineTo(dest.x, dest.y - r + 3);
      g.moveTo(dest.x, dest.y + r - 3);
      g.lineTo(dest.x, dest.y + r + 4);
      g.strokePath();
      g.fillStyle(0xfff0be, 0.95);
      g.fillCircle(dest.x, dest.y, 2.5);
    }
  }

  private drawPortMarkers(): void {
    const g = this.portRingGraphics;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.2);
    const canDockId =
      this.currentState.status.kind === 'sailing'
        ? this.currentState.status.canDockPortId
        : this.currentState.status.portId;
    const targetPortId = this.activeRoute?.targetPortId ?? null;

    for (const port of this.dataRef.ports) {
      const isCanDock = canDockId === port.id;
      const isHovered = this.hoverPort?.id === port.id;
      const isHighlighted =
        this.highlightedPortId === port.id || targetPortId === port.id || isHovered;
      const isVisited = this.currentState.stats.portsVisited.includes(port.id);
      const ownerId = getPortOwnerId(this.currentState.diplomacy, this.dataRef, port.id);
      const faction = this.dataRef.factionsById.get(ownerId);
      const factionHex = faction ? parseInt(faction.color.replace('#', ''), 16) : 0x9ab3c4;
      const blockade = getActiveBlockadeForPort(this.currentState.worldEvents, port.id, this.currentState.day);
      const isHostile =
        !port.isFreePort &&
        !port.isOutlawPort &&
        getPlayerRelation(this.currentState.diplomacy, ownerId).standing === 'hostile';

      if (blockade) {
        g.lineStyle(2.4, 0xd64545, 0.55 + pulse * 0.4);
        g.strokeCircle(port.x, port.y, 17 + pulse * 6);
      } else if (isHostile) {
        g.lineStyle(1.8, 0xe06c64, 0.65);
        g.strokeCircle(port.x, port.y, 16);
      }

      if (isHighlighted) {
        g.lineStyle(isHovered ? 2.6 : 2.2, 0xffd166, 0.45 + pulse * 0.45);
        g.strokeCircle(port.x, port.y, (isHovered ? 21 : 25) + pulse * 7);
      }

      if (isCanDock) {
        g.lineStyle(2, 0xf7d279, 0.35 + pulse * 0.45);
        g.strokeCircle(port.x, port.y, WORLD_CONSTANTS.DOCK_RADIUS);
        g.fillStyle(0xf7d279, 0.08 + pulse * 0.06);
        g.fillCircle(port.x, port.y, WORLD_CONSTANTS.DOCK_RADIUS);
      }

      // Outer faction-colored harbor ring
      const ringR = isHovered ? 11 : 9;
      g.fillStyle(0x11273b, 0.92);
      g.fillCircle(port.x, port.y, ringR);
      g.lineStyle(
        2.6,
        isHighlighted ? 0xffd166 : blockade ? 0xd64545 : isVisited ? factionHex : 0x9ab3c4,
        0.95,
      );
      g.strokeCircle(port.x, port.y, ringR);

      // Warm harbor lantern dot
      g.fillStyle(
        blockade
          ? 0xf28482
          : port.isOutlawPort
            ? 0xd69e2e
            : isCanDock || isHovered
              ? 0xffdf80
              : isVisited
                ? 0xeec16d
                : 0xc6dae6,
        1,
      );
      g.fillCircle(port.x, port.y, isHovered ? 5 : 4);

      const label = this.portLabels.get(port.id);
      if (label) {
        const suffix = blockade ? ' [봉쇄]' : port.isOutlawPort ? ' [무법]' : isHostile ? ' [적대]' : '';
        label.setText(`${port.name}${suffix}`);
        label.setColor(
          blockade
            ? '#ff9e9e'
            : isHighlighted
              ? '#ffd97d'
              : isCanDock
                ? '#fff3cc'
                : '#f0e2c3',
        );
        label.setScale(isHovered ? 1.07 : 1);
      }
    }
  }

  private drawEffects(dt: number): void {
    const g = this.fxGraphics;
    g.clear();

    // Wake foam rings fading behind stern.
    for (let i = this.wakeTrail.length - 1; i >= 0; i--) {
      const dot = this.wakeTrail[i];
      if (!dot) continue;
      dot.life -= dt;
      if (dot.life <= 0) {
        this.wakeTrail.splice(i, 1);
        continue;
      }
      const ratio = dot.life / dot.maxLife;
      const r = dot.radius + (1 - ratio) * 7.5;
      g.fillStyle(0xe8f7fb, ratio * 0.34);
      g.fillCircle(dot.x, dot.y, r);
    }

    // Expanding click confirmation / inland rejection ripples.
    for (let i = this.clickRipples.length - 1; i >= 0; i--) {
      const rip = this.clickRipples[i];
      if (!rip) continue;
      rip.life -= dt;
      if (rip.life <= 0) {
        this.clickRipples.splice(i, 1);
        continue;
      }
      const progress = 1 - rip.life / rip.maxLife;
      const alpha = (1 - progress) * 0.85;
      if (rip.isCross) {
        const s = 6 + progress * 4;
        g.lineStyle(2.4, rip.color, alpha);
        g.beginPath();
        g.moveTo(rip.x - s, rip.y - s);
        g.lineTo(rip.x + s, rip.y + s);
        g.moveTo(rip.x + s, rip.y - s);
        g.lineTo(rip.x - s, rip.y + s);
        g.strokePath();
      } else {
        g.lineStyle(2, rip.color, alpha);
        g.strokeCircle(rip.x, rip.y, 6 + progress * 22);
      }
    }

    // Subtle sea hover preview cursor ring when sailing.
    if (
      this.currentState.status.kind === 'sailing' &&
      !this.titleMode &&
      !this.dragState?.isDragging &&
      !this.hoverPort &&
      !this.hoverLandBlocked &&
      this.hoverWorldPt
    ) {
      const pt = this.hoverSnappedPt ?? this.hoverWorldPt;
      g.lineStyle(1.4, 0xf6d784, this.hoverSnappedPt ? 0.55 : 0.4);
      g.strokeCircle(pt.x, pt.y, 7);
      g.fillStyle(0xf6d784, 0.32);
      g.fillCircle(pt.x, pt.y, 2);
    }
  }

  private updateHoverTooltip(): void {
    if (
      this.titleMode ||
      this.dragState?.isDragging ||
      this.currentState.status.kind !== 'sailing'
    ) {
      this.hoverTooltip.setVisible(false);
      return;
    }

    if (this.hoverNpc) {
      const f = this.hoverNpc;
      const d = distance(this.currentState.ship.x, this.currentState.ship.y, f.x, f.y);
      const roleTag =
        f.kind === 'merchant'
          ? '상선'
          : f.kind === 'navy'
            ? '해군'
            : f.kind === 'privateer'
              ? '사략선'
              : f.kind === 'named_pirate'
                ? '네임드 해적'
                : f.kind === 'rival'
                  ? '네임드 라이벌'
                  : '해적';
      const action = d <= 85 ? '클릭: 조우/교전' : '클릭: 추적 항해';
      this.hoverTooltip.setText(`[${roleTag}] ${f.name} (${f.captainName}) — ${action}`);
      this.hoverTooltip.setPosition(f.x, f.y - 28).setOrigin(0.5, 1).setVisible(true);
      return;
    }

    if (!this.hoverPort) {
      this.hoverTooltip.setVisible(false);
      return;
    }

    const p = this.hoverPort;
    const isCanDock = this.currentState.status.canDockPortId === p.id;
    const distNm = Math.round(
      distance(this.currentState.ship.x, this.currentState.ship.y, p.x, p.y) * 0.6,
    );
    const ownerId = getPortOwnerId(this.currentState.diplomacy, this.dataRef, p.id);
    const factionName = this.dataRef.factionsById.get(ownerId)?.shortName ?? '';
    const risk = computePortRisk(this.currentState, this.dataRef, p.id);
    const blockade = getActiveBlockadeForPort(this.currentState.worldEvents, p.id, this.currentState.day);
    const actionText = isCanDock ? '클릭: 즉시 입항' : `자동 항해 (${distNm}해리)`;
    this.hoverTooltip.setText(
      `${p.name} [${factionName}${blockade ? ' · 봉쇄' : ''} · 위험:${risk.label}] — ${actionText}`,
    );
    const tipBelow = p.y < 140;
    const tipY = tipBelow ? p.y + 44 : p.y - 34;
    this.hoverTooltip.setPosition(p.x, tipY);
    this.hoverTooltip.setOrigin(0.5, tipBelow ? 0 : 1);
    this.hoverTooltip.setVisible(true);
  }
}
