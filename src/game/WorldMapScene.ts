import Phaser from 'phaser';
import {
  advanceSailingStep,
  distance,
  dockAtPort,
  WORLD_CONSTANTS,
} from '../core/index.ts';
import type { GameState, PortId, ShipId, StaticGameData } from '../core/index.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { buildMediterraneanMapCanvas, buildShipSpriteCanvas } from './mapTexture.ts';

export interface SceneCallbacks {
  readonly onStateUpdate: (state: GameState) => void;
  readonly onDock: (state: GameState, portId: PortId) => void;
  readonly onRescue: (state: GameState, portId: PortId) => void;
  readonly onToast: (text: string, tone: 'info' | 'gold' | 'warning') => void;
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

export class WorldMapScene extends Phaser.Scene {
  private readonly dataRef: StaticGameData;
  private readonly callbacks: SceneCallbacks;
  private currentState: GameState;
  private speedScale: 0 | 1 | 2 = 1;
  private highlightedPortId: PortId | null = null;
  private titleMode = true;

  private shipSprite!: Phaser.GameObjects.Image;
  private activeShipTextureId: ShipId | null = null;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private windGraphics!: Phaser.GameObjects.Graphics;
  private portRingGraphics!: Phaser.GameObjects.Graphics;
  private portLabels = new Map<PortId, Phaser.GameObjects.Text>();

  private targetPoint: { x: number; y: number; autoDockPortId: PortId | null } | null = null;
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
  private wakeTimer = 0;
  private uiSyncTimer = 0;
  private lastBumpSoundTime = 0;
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
    // Clear previous click-to-sail destination when docking or undocking externally.
    if (prevStatus !== nextState.status.kind) {
      this.targetPoint = null;
    }
  }

  public setSpeedScale(scale: 0 | 1 | 2): void {
    this.speedScale = scale;
  }

  public setTitleMode(active: boolean): void {
    this.titleMode = active;
    if (!active && this.cameras?.main) {
      this.cameras.main.setZoom(this.lastCameraZoom);
      this.cameras.main.startFollow(this.shipSprite, true, 0.08, 0.08);
    }
  }

  public setHighlightedPort(portId: PortId | null): void {
    this.highlightedPortId = portId;
  }

  public adjustZoom(delta: number): void {
    if (!this.cameras?.main) return;
    const next = Phaser.Math.Clamp(this.cameras.main.zoom + delta, 0.68, 2.0);
    this.lastCameraZoom = next;
    this.cameras.main.setZoom(next);
  }

  public focusShip(): void {
    if (!this.cameras?.main || !this.shipSprite) return;
    this.cameras.main.pan(this.shipSprite.x, this.shipSprite.y, 400, 'Sine.easeInOut');
  }

  public tryDockNearest(): void {
    if (this.currentState.status.kind !== 'sailing') return;
    const portId = this.currentState.status.canDockPortId;
    if (!portId) return;
    const res = dockAtPort(this.currentState, this.dataRef, portId);
    if (res.ok) {
      this.currentState = res.value;
      this.targetPoint = null;
      soundEngine.play('bell');
      this.callbacks.onDock(res.value, portId);
    }
  }

  public sailTowardPort(portId: PortId): void {
    const port = this.dataRef.portsById.get(portId);
    if (!port) return;
    this.targetPoint = { x: port.x, y: port.y, autoDockPortId: portId };
  }

  public create(): void {
    const { worldWidth, worldHeight } = this.dataRef.geometry;

    // Generate cartographic chart texture once.
    const mapCanvas = buildMediterraneanMapCanvas(this.dataRef);
    this.textures.addCanvas('mediterranean_chart', mapCanvas);
    this.add.image(0, 0, 'mediterranean_chart').setOrigin(0, 0);

    // Generate ship textures for all 5 classes at unified scale.
    for (const ship of this.dataRef.ships) {
      const shipCanvas = buildShipSpriteCanvas(ship.id);
      this.textures.addCanvas(`ship_${ship.id}`, shipCanvas);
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
    this.portRingGraphics = this.add.graphics();
    this.fxGraphics = this.add.graphics();

    // Render interactive port markers and vintage labels.
    for (const port of this.dataRef.ports) {
      const hitZone = this.add
        .circle(port.x, port.y, 18, 0x000000, 0.001)
        .setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.titleMode || this.currentState.status.kind !== 'sailing') return;
        pointer.event.stopPropagation();
        soundEngine.unlock();
        if (this.currentState.status.canDockPortId === port.id) {
          this.tryDockNearest();
        } else {
          this.targetPoint = { x: port.x, y: port.y, autoDockPortId: port.id };
          soundEngine.play('click');
          this.callbacks.onToast(`${port.name} 방향으로 침로를 설정했습니다.`, 'info');
        }
      });

      // Port label offset slightly north or south to stay clear of water lane markers.
      const offsetY =
        port.id === 'alexandria' || port.id === 'tunis' || port.id === 'seville' ? 22 : -22;
      const label = this.add
        .text(port.x, port.y + offsetY, port.name, {
          fontFamily: '"Noto Serif KR", "Noto Sans KR", serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f7ecd3',
          stroke: '#102437',
          strokeThickness: 3.5,
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      label.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.titleMode || this.currentState.status.kind !== 'sailing') return;
        pointer.event.stopPropagation();
        soundEngine.unlock();
        if (this.currentState.status.canDockPortId === port.id) {
          this.tryDockNearest();
        } else {
          this.targetPoint = { x: port.x, y: port.y, autoDockPortId: port.id };
          soundEngine.play('click');
          this.callbacks.onToast(`${port.name} 방향으로 침로를 설정했습니다.`, 'info');
        }
      });
      this.portLabels.set(port.id, label);
    }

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
      cam.startFollow(this.shipSprite, true, 0.08, 0.08);
    }

    // Click-to-sail on open water.
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.titleMode || this.currentState.status.kind !== 'sailing') return;
      soundEngine.unlock();
      if (pointer.rightButtonDown()) return;
      const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
      this.targetPoint = { x: worldPt.x, y: worldPt.y, autoDockPortId: null };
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

    // Compute steering vector from keyboard (overrides click-to-sail) or target waypoint.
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
        this.targetPoint = null;
      } else if (this.targetPoint) {
        const d = distance(
          this.currentState.ship.x,
          this.currentState.ship.y,
          this.targetPoint.x,
          this.targetPoint.y,
        );
        if (this.targetPoint.autoDockPortId && d <= WORLD_CONSTANTS.DOCK_RADIUS - 8) {
          const dockId = this.targetPoint.autoDockPortId;
          this.targetPoint = null;
          const res = dockAtPort(this.currentState, this.dataRef, dockId);
          if (res.ok) {
            this.currentState = res.value;
            soundEngine.play('bell');
            this.callbacks.onDock(res.value, dockId);
          }
        } else if (d < 10) {
          this.targetPoint = null;
        } else {
          desiredHeadingRad = Math.atan2(
            this.targetPoint.y - this.currentState.ship.y,
            this.targetPoint.x - this.currentState.ship.x,
          );
          throttle = d < 32 ? 0.55 : 1;
        }
      }

      const step = advanceSailingStep(this.currentState, this.dataRef, {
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
        this.targetPoint = null;
        soundEngine.play('alert');
        this.callbacks.onRescue(step.state, step.rescuedToPortId);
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
      }
    }

    this.drawWindStreaks(dt);
    this.drawPortMarkers();
    this.drawEffects(dt);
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

  private drawPortMarkers(): void {
    const g = this.portRingGraphics;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.2);
    const canDockId =
      this.currentState.status.kind === 'sailing'
        ? this.currentState.status.canDockPortId
        : this.currentState.status.portId;

    for (const port of this.dataRef.ports) {
      const isCanDock = canDockId === port.id;
      const isHighlighted = this.highlightedPortId === port.id;
      const isVisited = this.currentState.stats.portsVisited.includes(port.id);

      if (isHighlighted) {
        g.lineStyle(2.5, 0xf2b949, 0.45 + pulse * 0.45);
        g.strokeCircle(port.x, port.y, 26 + pulse * 10);
      }

      if (isCanDock) {
        g.lineStyle(2, 0xf7d279, 0.35 + pulse * 0.45);
        g.strokeCircle(port.x, port.y, WORLD_CONSTANTS.DOCK_RADIUS);
        g.fillStyle(0xf7d279, 0.08 + pulse * 0.06);
        g.fillCircle(port.x, port.y, WORLD_CONSTANTS.DOCK_RADIUS);
      }

      // Outer brass harbor ring
      g.fillStyle(0x11273b, 0.92);
      g.fillCircle(port.x, port.y, 9);
      g.lineStyle(2.2, isHighlighted ? 0xffd166 : isVisited ? 0xe0b565 : 0x9ab3c4, 0.95);
      g.strokeCircle(port.x, port.y, 9);

      // Warm harbor lantern dot
      g.fillStyle(isCanDock ? 0xffdf80 : isVisited ? 0xeec16d : 0xc6dae6, 1);
      g.fillCircle(port.x, port.y, 4);

      const label = this.portLabels.get(port.id);
      if (label) {
        label.setColor(isHighlighted ? '#ffd97d' : isCanDock ? '#fff3cc' : '#f0e2c3');
      }
    }
  }

  private drawEffects(dt: number): void {
    const g = this.fxGraphics;
    g.clear();

    // Wake foam rings fading behind stern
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

    // Course line & beacon when click-to-sail is active
    if (this.targetPoint && this.currentState.status.kind === 'sailing') {
      const tx = this.targetPoint.x;
      const ty = this.targetPoint.y;
      g.lineStyle(1.8, 0xf2d17b, 0.55);
      g.beginPath();
      g.moveTo(this.currentState.ship.x, this.currentState.ship.y);
      g.lineTo(tx, ty);
      g.strokePath();

      const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5);
      g.lineStyle(2, 0xf6d784, 0.85);
      g.strokeCircle(tx, ty, 7 + pulse * 5);
      g.fillStyle(0xf6d784, 0.7);
      g.fillCircle(tx, ty, 2.5);
    }
  }
}
