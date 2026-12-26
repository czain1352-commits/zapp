/**
 * Zapp Universal Game Bridge
 *
 * Reusable host-side postMessage bridge for safely communicating with
 * independently hosted external games inside a sandboxed iframe.
 *
 * Enforces:
 * - Strict event.source check against the bound iframe contentWindow
 * - Strict event.origin allowlist verification
 * - Strict envelope & payload schema validation (all 9 required events)
 * - Short-lived signed session token initialization (kept in memory only)
 * - Automatic expiration timer and immediate revocation signaling
 * - Server-side event verification via /api/game-bridge/events
 */

import {
  isOriginAllowed,
  validateBridgeEnvelope,
  ZAPP_GAME_BRIDGE_PROTOCOL,
  type GameBridgeEnvelope,
  type GameBridgeEventType,
} from '../../core/gameConnectorPolicy';
import { sendBridgeEventToServer } from '../../services/gameConnectorService';

export interface BridgeTelemetryEntry {
  id: string;
  timestampMs: number;
  direction: 'inbound' | 'outbound' | 'rejected' | 'server';
  eventType: string;
  ok: boolean;
  message: string;
}

export interface UniversalGameBridgeOptions {
  gameId: string;
  sessionId: string;
  sessionToken: string;
  expiresAtMs: number;
  allowedOrigins: string[];
  iframeWindow?: () => Window | null;
  maxScorePerEvent?: number;
  onLog?: (entry: BridgeTelemetryEntry) => void;
  onVerifiedEvent?: (envelope: GameBridgeEnvelope, serverResult: { persisted: boolean }) => void;
  onExpired?: () => void;
}

export class UniversalGameBridge {
  private readonly opts: UniversalGameBridgeOptions;
  private listener: ((event: MessageEvent) => void) | null = null;
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;
  private active = false;

  constructor(opts: UniversalGameBridgeOptions) {
    this.opts = opts;
  }

  private emitLog(
    direction: BridgeTelemetryEntry['direction'],
    eventType: string,
    ok: boolean,
    message: string,
  ): void {
    this.opts.onLog?.({
      id: `bt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestampMs: Date.now(),
      direction,
      eventType,
      ok,
      message,
    });
  }

  start(): void {
    if (this.active) return;
    this.active = true;

    this.listener = (event: MessageEvent) => {
      void this.handleMessageEvent(event);
    };
    window.addEventListener('message', this.listener);

    const remainingMs = this.opts.expiresAtMs - Date.now();
    if (remainingMs <= 0) {
      this.handleExpiry();
    } else {
      this.expiryTimer = setTimeout(() => this.handleExpiry(), Math.min(remainingMs, 60 * 60 * 1000));
    }
  }

  stop(): void {
    if (this.listener) {
      window.removeEventListener('message', this.listener);
      this.listener = null;
    }
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
    this.active = false;
  }

  sendInitHandshake(targetOrigin: string): void {
    const targetWin = this.opts.iframeWindow?.();
    if (!targetWin) {
      this.emitLog('outbound', 'ZAPP_INIT', false, 'No active iframe window attached.');
      return;
    }
    if (!isOriginAllowed(targetOrigin, this.opts.allowedOrigins)) {
      this.emitLog('rejected', 'ZAPP_INIT', false, `Blocked handshake to unauthorized origin: ${targetOrigin}`);
      return;
    }
    targetWin.postMessage(
      {
        protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
        type: 'ZAPP_INIT',
        gameId: this.opts.gameId,
        sessionId: this.opts.sessionId,
        sessionToken: this.opts.sessionToken,
        expiresAtMs: this.opts.expiresAtMs,
      },
      targetOrigin,
    );
    this.emitLog('outbound', 'ZAPP_INIT', true, `Sent signed session handshake to ${targetOrigin}`);
  }

  notifyRevoked(targetOrigin?: string): void {
    const targetWin = this.opts.iframeWindow?.();
    const origin = targetOrigin || this.opts.allowedOrigins[0];
    if (targetWin && origin && isOriginAllowed(origin, this.opts.allowedOrigins)) {
      targetWin.postMessage(
        {
          protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
          type: 'ZAPP_SESSION_REVOKED',
          gameId: this.opts.gameId,
          sessionId: this.opts.sessionId,
        },
        origin,
      );
    }
    this.emitLog('outbound', 'ZAPP_SESSION_REVOKED', true, 'Session revoked; bridge stopped.');
    this.stop();
  }

  private handleExpiry(): void {
    this.emitLog('rejected', 'SESSION_EXPIRED', false, 'Signed game session token expired.');
    this.stop();
    this.opts.onExpired?.();
  }

  async handleMessageEvent(event: MessageEvent): Promise<{ ok: boolean; error?: string }> {
    if (!this.active) {
      return { ok: false, error: 'Bridge is inactive.' };
    }
    if (this.opts.iframeWindow) {
      const expected = this.opts.iframeWindow();
      if (!expected || event.source !== expected) {
        this.emitLog('rejected', 'SOURCE_MISMATCH', false, 'Rejected message from unrecognized window source.');
        return { ok: false, error: 'Unauthorized message source.' };
      }
    }
    return this.processValidatedMessage(event.origin, event.data);
  }

  /**
   * Validates origin + schema + session binding and forwards the verified event
   * to the Zapp server. Also used directly by the Admin Test Sandbox harness.
   */
  async processValidatedMessage(
    origin: string,
    rawData: unknown,
    options: { allowAdminSandboxOrigin?: boolean } = {},
  ): Promise<{ ok: boolean; error?: string; persisted?: boolean }> {
    if (!this.active) {
      return { ok: false, error: 'Bridge session is inactive or revoked.' };
    }
    if (Date.now() > this.opts.expiresAtMs) {
      this.handleExpiry();
      return { ok: false, error: 'Session token expired.' };
    }

    const originValid =
      (options.allowAdminSandboxOrigin && origin === this.opts.allowedOrigins[0]) ||
      isOriginAllowed(origin, this.opts.allowedOrigins);
    if (!originValid) {
      const msg = `Rejected message from unauthorized origin: "${origin || 'unknown'}"`;
      this.emitLog('rejected', 'ORIGIN_REJECTED', false, msg);
      return { ok: false, error: msg };
    }

    const schemaCheck = validateBridgeEnvelope(rawData, {
      maxScorePerEvent: this.opts.maxScorePerEvent,
    });
    if (!schemaCheck.ok) {
      this.emitLog('rejected', 'SCHEMA_REJECTED', false, schemaCheck.error);
      return { ok: false, error: schemaCheck.error };
    }

    const env = schemaCheck.envelope;
    if (env.gameId !== this.opts.gameId || env.sessionId !== this.opts.sessionId) {
      const msg = 'Rejected event: gameId/sessionId does not match the active signed session.';
      this.emitLog('rejected', env.type, false, msg);
      return { ok: false, error: msg };
    }

    this.emitLog('inbound', env.type, true, `Accepted schema-valid ${env.type} from ${origin}`);
    try {
      const serverRes = await sendBridgeEventToServer({
        sessionToken: this.opts.sessionToken,
        origin,
        envelope: env,
      });
      this.emitLog(
        'server',
        env.type,
        true,
        `Server verified ${env.type} (${serverRes.persisted ? 'persisted in Firestore' : 'verified'}; rewardsGranted=false).`,
      );
      this.opts.onVerifiedEvent?.(env, { persisted: serverRes.persisted });
      return { ok: true, persisted: serverRes.persisted };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server rejected bridge event.';
      this.emitLog('rejected', env.type, false, msg);
      return { ok: false, error: msg };
    }
  }

  buildEnvelope(type: GameBridgeEventType, payload: Record<string, unknown> = {}): GameBridgeEnvelope {
    return {
      protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
      eventId: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      gameId: this.opts.gameId,
      sessionId: this.opts.sessionId,
      timestampMs: Date.now(),
      payload,
    };
  }
}
