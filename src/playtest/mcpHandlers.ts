import type {
  CaptureChoice,
  FactionId,
  GoodId,
  NpcFleetId,
  OfficerId,
  PortId,
  ShipId,
} from '../core/index.ts';
import { PlaytestSession } from './session.ts';
import type {
  PlaytestVisibility,
  TesterNoteCategory,
  TesterSentiment,
} from './types.ts';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_SERVER_NAME = 'salt-and-sovereign-playtest';
export const MCP_SERVER_VERSION = '0.5.0';

export interface JsonRpcRequest {
  readonly jsonrpc: '2.0';
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result?: unknown;
  readonly error?: {
    readonly code: number;
    readonly message: string;
    readonly data?: unknown;
  };
}

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: {
    readonly type: 'object';
    readonly properties: Readonly<Record<string, unknown>>;
    readonly required?: readonly string[];
  };
}

const NOTE_CATEGORIES: readonly TesterNoteCategory[] = [
  'fun',
  'ux',
  'balance',
  'pacing',
  'economy',
  'navigation',
  'bug',
  'suggestion',
];

const NOTE_SENTIMENTS: readonly TesterSentiment[] = ['positive', 'neutral', 'negative'];

export const PLAYTEST_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'playtest_new_game',
    description:
      'Start a fresh Salt and Sovereign playtest session. Use visibility="player" for authentic fog-of-war playtesting or "inspector" for QA balance inspection.',
    inputSchema: {
      type: 'object',
      properties: {
        startingPortId: {
          type: 'string',
          description: 'Optional starting port ID (e.g. lisbon, seville, marseille, venice).',
        },
        seed: {
          type: 'number',
          description: 'Optional deterministic RNG seed (uint32).',
        },
        visibility: {
          type: 'string',
          enum: ['player', 'inspector'],
          description: 'Fog-of-war mode: player (default) or inspector.',
        },
      },
    },
  },
  {
    name: 'playtest_observe',
    description:
      'Return the current structured game observation (day, ducats, ship, wind, current port market, shipyard, supplies, ledger trade routes, active route, Galleon progress, recent log).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'playtest_list_ports',
    description:
      'List all 10 Mediterranean ports with coordinates, distance, visited status, and ledger prices. In inspector mode, also includes live actual market prices.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'playtest_trade',
    description: 'Buy or sell cargo at the currently docked port market.',
    inputSchema: {
      type: 'object',
      properties: {
        side: {
          type: 'string',
          enum: ['buy', 'sell'],
          description: 'Whether to buy or sell.',
        },
        goodId: {
          type: 'string',
          description: 'Good ID (salt, grain, timber, olive_oil, wine, glass, silk, spices).',
        },
        quantity: {
          description: 'Positive integer quantity, or "max" (buy) / "all" (sell).',
          oneOf: [
            { type: 'number' },
            { type: 'string', enum: ['max', 'all'] },
          ],
        },
      },
      required: ['side', 'goodId', 'quantity'],
    },
  },
  {
    name: 'playtest_shipyard',
    description: 'Repair hull damage or buy/trade-in a ship at the docked port shipyard.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['buy_ship', 'repair'],
        },
        shipId: {
          type: 'string',
          description: 'Required when action="buy_ship" (caravel, cog, brigantine, carrack, galleon).',
        },
        hullPoints: {
          type: 'number',
          description: 'Optional hull points to repair when action="repair" (omit for full repair).',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'playtest_supplies',
    description: 'Resupply food/water, hire/dismiss crew, or rest one day at the docked port.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['buy_food', 'buy_water', 'adjust_crew', 'rest'],
        },
        amount: {
          type: 'number',
          description: 'Quantity for buy_food/buy_water, or signed delta for adjust_crew.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'playtest_sail_to_port',
    description:
      'Set sail (if docked), compute A* sea route to a port, and optionally fast-forward simulation until arrival, rescue, low-supply alert, or maxDays.',
    inputSchema: {
      type: 'object',
      properties: {
        portId: {
          type: 'string',
          description: 'Destination port ID.',
        },
        autoAdvance: {
          type: 'boolean',
          description: 'If true (default), simulate voyage until stop condition.',
        },
        maxDays: {
          type: 'number',
          description: 'Maximum sailing days to simulate (default 25).',
        },
        stopOnLowSupplyDays: {
          type: 'number',
          description: 'Pause voyage if remaining food or water days fall to or below this value (default 2).',
        },
        autoAvoidEncounters: {
          type: 'boolean',
          description: 'If true, automatically avoid hostile NPC encounters during fast-forward (default false).',
        },
      },
      required: ['portId'],
    },
  },
  {
    name: 'playtest_tavern',
    description: 'Hire or dismiss an officer at the docked port tavern.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['hire_officer', 'dismiss_officer'] },
        officerId: { type: 'string', description: 'Officer ID.' },
      },
      required: ['action', 'officerId'],
    },
  },
  {
    name: 'playtest_cabins',
    description: 'Refit ship cabin allocation (cargo, guns, quarters) at a docked port.',
    inputSchema: {
      type: 'object',
      properties: {
        cargo: { type: 'number' },
        guns: { type: 'number' },
        quarters: { type: 'number' },
      },
      required: ['cargo', 'guns', 'quarters'],
    },
  },
  {
    name: 'playtest_diplomacy',
    description: 'Manage false flag, letters of marque, or pardon/bribe with a major faction.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['set_false_flag', 'sign_marque', 'resign_marque', 'pardon'],
        },
        factionId: {
          type: 'string',
          description: 'Target faction ID (omit or null for neutral flag).',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'playtest_encounter',
    description: 'Initiate an encounter with a visible NPC fleet, or engage/avoid the active encounter.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['initiate', 'engage', 'avoid'] },
        fleetId: { type: 'string', description: 'Required when action="initiate".' },
      },
      required: ['action'],
    },
  },
  {
    name: 'playtest_battle',
    description: 'Execute a turn-based tactical naval battle action or finish a concluded battle.',
    inputSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: [
            'move_forward',
            'turn_left',
            'turn_right',
            'broadside_port',
            'broadside_starboard',
            'board',
            'brace',
            'flee',
            'end_turn',
            'finish',
          ],
        },
        captureChoice: {
          type: 'string',
          enum: ['keep_ship', 'sell_prize'],
          description: 'Used when type="finish" after victory_captured.',
        },
      },
      required: ['type'],
    },
  },
  {
    name: 'playtest_sail_to_point',
    description:
      'Plot a route to world coordinates (x, y) to test coastal snapping, inland blocking, or open-sea navigation.',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Target world X coordinate.' },
        y: { type: 'number', description: 'Target world Y coordinate.' },
        autoAdvance: { type: 'boolean', description: 'Auto-advance voyage (default true).' },
        maxDays: { type: 'number', description: 'Max sailing days (default 10).' },
      },
      required: ['x', 'y'],
    },
  },
  {
    name: 'playtest_advance_time',
    description:
      'Advance sailing simulation while at sea (along active route or with a manual heading/throttle).',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Days to advance (default 3).' },
        desiredHeadingRad: {
          type: 'number',
          description: 'Optional manual heading in radians (0=East, PI/2=South).',
        },
        throttle: {
          type: 'number',
          description: 'Optional throttle in [0, 1].',
        },
        stopOnLowSupplyDays: {
          type: 'number',
          description: 'Stop if supply days fall to or below this value (default 1).',
        },
      },
    },
  },
  {
    name: 'playtest_dock',
    description: 'Dock at the nearest port within docking radius (or a specified portId).',
    inputSchema: {
      type: 'object',
      properties: {
        portId: { type: 'string', description: 'Optional target port ID.' },
      },
    },
  },
  {
    name: 'playtest_save_roundtrip',
    description:
      'Export the current state using the versioned save schema (v3), validate/parse it back, and optionally reload it.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['export', 'import', 'verify_roundtrip'],
          description: 'verify_roundtrip (default) exports and re-validates via parseSaveJson.',
        },
        rawJson: {
          type: 'string',
          description: 'Required when action="import".',
        },
      },
    },
  },
  {
    name: 'playtest_record_note',
    description:
      'Record a structured playtester impression during play (fun, ux, balance, pacing, economy, navigation, bug, or suggestion).',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: NOTE_CATEGORIES,
        },
        sentiment: {
          type: 'string',
          enum: NOTE_SENTIMENTS,
        },
        text: {
          type: 'string',
          description: 'Specific, grounded observation or player reaction.',
        },
      },
      required: ['category', 'sentiment', 'text'],
    },
  },
  {
    name: 'playtest_get_report',
    description:
      'Return the playtest session report combining hard telemetry (profit/day, rescues, wind efficiency, failed actions, visited ports) and all recorded tester notes.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function isVisibility(value: unknown): value is PlaytestVisibility {
  return value === 'player' || value === 'inspector';
}

function isNoteCategory(value: unknown): value is TesterNoteCategory {
  return typeof value === 'string' && (NOTE_CATEGORIES as readonly string[]).includes(value);
}

function isNoteSentiment(value: unknown): value is TesterSentiment {
  return typeof value === 'string' && (NOTE_SENTIMENTS as readonly string[]).includes(value);
}

function mcpTextResult(payload: unknown, isError = false): {
  readonly content: readonly { readonly type: 'text'; readonly text: string }[];
  readonly isError?: boolean;
} {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

export function callPlaytestTool(
  session: PlaytestSession,
  name: string,
  args: Record<string, unknown>,
): {
  readonly content: readonly { readonly type: 'text'; readonly text: string }[];
  readonly isError?: boolean;
} {
  switch (name) {
    case 'playtest_new_game': {
      const startingPortId = asString(args.startingPortId);
      const seed = asFiniteNumber(args.seed);
      const visibility = isVisibility(args.visibility) ? args.visibility : undefined;
      const outcome = session.newGame({
        ...(startingPortId ? { startingPortId: startingPortId as PortId } : {}),
        ...(seed !== undefined ? { seed } : {}),
        ...(visibility ? { visibility } : {}),
      });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_observe':
      return mcpTextResult(session.observe());

    case 'playtest_list_ports':
      return mcpTextResult({
        visibility: session.getVisibility(),
        ports: session.listPorts(),
      });

    case 'playtest_trade': {
      const side = asString(args.side);
      const goodId = asString(args.goodId);
      if (!goodId || (side !== 'buy' && side !== 'sell')) {
        return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'side and goodId are required.' }, true);
      }
      if (side === 'buy') {
        const qty: number | 'max' | undefined =
          args.quantity === 'max' ? 'max' : asFiniteNumber(args.quantity);
        if (qty === undefined) {
          return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'quantity must be a number or "max".' }, true);
        }
        const outcome = session.buy(goodId as GoodId, qty);
        return mcpTextResult(outcome, !outcome.ok);
      }
      const qty: number | 'all' | undefined =
        args.quantity === 'all' ? 'all' : asFiniteNumber(args.quantity);
      if (qty === undefined) {
        return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'quantity must be a number or "all".' }, true);
      }
      const outcome = session.sell(goodId as GoodId, qty);
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_shipyard': {
      const action = asString(args.action);
      if (action !== 'buy_ship' && action !== 'repair') {
        return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'action must be buy_ship or repair.' }, true);
      }
      const shipId = asString(args.shipId);
      const hullPoints = asFiniteNumber(args.hullPoints);
      const outcome = session.shipyardAction(action, {
        ...(shipId ? { shipId: shipId as ShipId } : {}),
        ...(hullPoints !== undefined ? { hullPoints } : {}),
      });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_supplies': {
      const action = asString(args.action);
      if (
        action !== 'buy_food' &&
        action !== 'buy_water' &&
        action !== 'adjust_crew' &&
        action !== 'rest'
      ) {
        return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'Invalid supplies action.' }, true);
      }
      const amount = asFiniteNumber(args.amount) ?? 0;
      const outcome = session.suppliesAction(action, amount);
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_sail_to_port': {
      const portId = asString(args.portId);
      if (!portId) {
        return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'portId is required.' }, true);
      }
      const autoAdvance = asBoolean(args.autoAdvance);
      const maxDays = asFiniteNumber(args.maxDays);
      const stopOnLowSupplyDays = asFiniteNumber(args.stopOnLowSupplyDays);
      const autoAvoidEncounters = asBoolean(args.autoAvoidEncounters);
      const outcome = session.sailToPort(portId as PortId, {
        ...(autoAdvance !== undefined ? { autoAdvance } : {}),
        ...(maxDays !== undefined ? { maxDays } : {}),
        ...(stopOnLowSupplyDays !== undefined ? { stopOnLowSupplyDays } : {}),
        ...(autoAvoidEncounters !== undefined ? { autoAvoidEncounters } : {}),
      });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_tavern': {
      const action = asString(args.action);
      const officerId = asString(args.officerId);
      if (!officerId || (action !== 'hire_officer' && action !== 'dismiss_officer')) {
        return mcpTextResult(
          { ok: false, error: 'INVALID_ARGS', summary: 'action and officerId are required.' },
          true,
        );
      }
      const outcome =
        action === 'hire_officer'
          ? session.hireOfficer(officerId as OfficerId)
          : session.dismissOfficer(officerId as OfficerId);
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_cabins': {
      const cargo = asFiniteNumber(args.cargo);
      const guns = asFiniteNumber(args.guns);
      const quarters = asFiniteNumber(args.quarters);
      if (cargo === undefined || guns === undefined || quarters === undefined) {
        return mcpTextResult(
          { ok: false, error: 'INVALID_ARGS', summary: 'cargo, guns, and quarters are required.' },
          true,
        );
      }
      const outcome = session.refitCabins({ cargo, guns, quarters });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_diplomacy': {
      const action = asString(args.action);
      if (
        action !== 'set_false_flag' &&
        action !== 'sign_marque' &&
        action !== 'resign_marque' &&
        action !== 'pardon'
      ) {
        return mcpTextResult(
          { ok: false, error: 'INVALID_ARGS', summary: 'Invalid diplomacy action.' },
          true,
        );
      }
      const factionId = args.factionId === null ? null : (asString(args.factionId) as FactionId | undefined);
      const outcome = session.diplomacyAction(action, factionId);
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_encounter': {
      const action = asString(args.action);
      if (action !== 'initiate' && action !== 'engage' && action !== 'avoid') {
        return mcpTextResult(
          { ok: false, error: 'INVALID_ARGS', summary: 'Invalid encounter action.' },
          true,
        );
      }
      const fleetId = asString(args.fleetId) as NpcFleetId | undefined;
      const outcome = session.encounterAction(action, fleetId);
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_battle': {
      const type = asString(args.type);
      const valid = [
        'move_forward',
        'turn_left',
        'turn_right',
        'broadside_port',
        'broadside_starboard',
        'board',
        'brace',
        'flee',
        'end_turn',
        'finish',
      ];
      if (!type || !valid.includes(type)) {
        return mcpTextResult(
          { ok: false, error: 'INVALID_ARGS', summary: 'Invalid battle action type.' },
          true,
        );
      }
      if (type === 'finish') {
        const choice = asString(args.captureChoice);
        const captureChoice: CaptureChoice | undefined =
          choice === 'keep_ship' || choice === 'sell_prize' ? choice : undefined;
        const outcome = session.battleAction({
          type: 'finish',
          ...(captureChoice ? { captureChoice } : {}),
        });
        return mcpTextResult(outcome, !outcome.ok);
      }
      const outcome = session.battleAction({
        type: type as
          | 'move_forward'
          | 'turn_left'
          | 'turn_right'
          | 'broadside_port'
          | 'broadside_starboard'
          | 'board'
          | 'brace'
          | 'flee'
          | 'end_turn',
      });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_sail_to_point': {
      const x = asFiniteNumber(args.x);
      const y = asFiniteNumber(args.y);
      if (x === undefined || y === undefined) {
        return mcpTextResult({ ok: false, error: 'INVALID_ARGS', summary: 'x and y numbers are required.' }, true);
      }
      const autoAdvance = asBoolean(args.autoAdvance);
      const maxDays = asFiniteNumber(args.maxDays);
      const outcome = session.sailToPoint(x, y, {
        ...(autoAdvance !== undefined ? { autoAdvance } : {}),
        ...(maxDays !== undefined ? { maxDays } : {}),
      });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_advance_time': {
      const days = asFiniteNumber(args.days);
      const desiredHeadingRad = asFiniteNumber(args.desiredHeadingRad);
      const throttle = asFiniteNumber(args.throttle);
      const stopOnLowSupplyDays = asFiniteNumber(args.stopOnLowSupplyDays);
      const outcome = session.advanceTime({
        ...(days !== undefined ? { days } : {}),
        ...(desiredHeadingRad !== undefined ? { desiredHeadingRad } : {}),
        ...(throttle !== undefined ? { throttle } : {}),
        ...(stopOnLowSupplyDays !== undefined ? { stopOnLowSupplyDays } : {}),
      });
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_dock': {
      const portId = asString(args.portId);
      const outcome = session.dock(portId ? (portId as PortId) : undefined);
      return mcpTextResult(outcome, !outcome.ok);
    }

    case 'playtest_save_roundtrip': {
      const action = asString(args.action) ?? 'verify_roundtrip';
      if (action === 'export') {
        return mcpTextResult({ ok: true, action, json: session.exportSave() });
      }
      if (action === 'import') {
        const rawJson = typeof args.rawJson === 'string' ? args.rawJson : '';
        const outcome = session.importSave(rawJson);
        return mcpTextResult(outcome, !outcome.ok);
      }
      const exported = session.exportSave();
      const verified = session.importSave(exported);
      return mcpTextResult(
        {
          ok: verified.ok,
          action: 'verify_roundtrip',
          bytes: exported.length,
          summary: verified.ok ? '세이브 직렬화·검증·복원 왕복 성공.' : verified.summary,
          ...(verified.ok ? {} : { error: verified.error }),
        },
        !verified.ok,
      );
    }

    case 'playtest_record_note': {
      const category = args.category;
      const sentiment = args.sentiment;
      const text = asString(args.text);
      if (!isNoteCategory(category) || !isNoteSentiment(sentiment) || !text) {
        return mcpTextResult(
          { ok: false, error: 'INVALID_ARGS', summary: 'category, sentiment, and text are required.' },
          true,
        );
      }
      const note = session.recordNote(category, sentiment, text);
      return mcpTextResult({ ok: true, note });
    }

    case 'playtest_get_report':
      return mcpTextResult(session.getReport());

    default:
      return mcpTextResult(
        { ok: false, error: 'UNKNOWN_TOOL', summary: `Unknown tool: ${name}` },
        true,
      );
  }
}

/**
 * Pure JSON-RPC 2.0 handler for the playtest MCP server.
 * Returns null for notifications that require no response.
 */
export function handleMcpMessage(
  session: PlaytestSession,
  raw: unknown,
): JsonRpcResponse | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  const msg = raw as Record<string, unknown>;
  const method = typeof msg.method === 'string' ? msg.method : null;
  const hasId = 'id' in msg;
  const id: string | number | null =
    typeof msg.id === 'string' || typeof msg.id === 'number' || msg.id === null ? msg.id : null;

  if (!method) {
    return hasId
      ? { jsonrpc: '2.0', id, error: { code: -32600, message: 'Missing method' } }
      : null;
  }

  // Notifications carry no id and expect no reply.
  if (!hasId || method.startsWith('notifications/')) {
    return null;
  }

  const params =
    typeof msg.params === 'object' && msg.params !== null && !Array.isArray(msg.params)
      ? (msg.params as Record<string, unknown>)
      : {};

  switch (method) {
    case 'initialize':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: MCP_SERVER_NAME,
            version: MCP_SERVER_VERSION,
          },
        },
      };

    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };

    case 'tools/list':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: PLAYTEST_MCP_TOOLS,
        },
      };

    case 'tools/call': {
      const toolName = asString(params.name);
      if (!toolName) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'Missing tool name' },
        };
      }
      const toolArgs =
        typeof params.arguments === 'object' &&
        params.arguments !== null &&
        !Array.isArray(params.arguments)
          ? (params.arguments as Record<string, unknown>)
          : {};
      return {
        jsonrpc: '2.0',
        id,
        result: callPlaytestTool(session, toolName, toolArgs),
      };
    }

    default:
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}

export function createPlaytestSession(options: {
  readonly visibility?: PlaytestVisibility;
  readonly seed?: number;
  readonly startingPortId?: PortId;
} = {}): PlaytestSession {
  return new PlaytestSession(options);
}
