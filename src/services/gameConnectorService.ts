import { auth } from '../core/firebase';
import type {
  ConnectedGameRecord,
  GameBridgeEnvelope,
  GameConfigurationRecord,
  GameConnectionLogRecord,
  GameConnectionStatus,
  GameConnectorDashboardStats,
  GameDiagnosticResult,
  GameFormInput,
  GamePublishPatchInput,
  GameSessionRecord,
  PublishedGameRecord,
} from '../core/gameConnectorPolicy';

export interface GameConnectorOverviewResponse {
  ok: true;
  stats: GameConnectorDashboardStats;
  games: ConnectedGameRecord[];
  configurations: Record<string, GameConfigurationRecord>;
  recentSessions: GameSessionRecord[];
  recentLogs: GameConnectionLogRecord[];
}

export interface SaveGameResponse {
  ok: true;
  game: ConnectedGameRecord;
  configuration: GameConfigurationRecord;
  oneTimeApiSecret?: string | null;
}

export interface TestSessionResponse {
  ok: true;
  sessionToken: string;
  session: GameSessionRecord;
  allowedOrigins: string[];
}

async function getBearerHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as Super Admin to manage external games.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function parseJsonOrThrow<T>(resp: Response): Promise<T> {
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (HTTP ${resp.status}).`);
  }
  return data as T;
}

export async function fetchGameConnectorOverviewAdmin(): Promise<GameConnectorOverviewResponse> {
  const resp = await fetch('/api/admin/game-connector/overview', {
    method: 'GET',
    headers: await getBearerHeaders(),
    cache: 'no-store',
  });
  return parseJsonOrThrow<GameConnectorOverviewResponse>(resp);
}

export async function registerConnectedGameAdmin(input: GameFormInput): Promise<SaveGameResponse> {
  const resp = await fetch('/api/admin/game-connector/games', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<SaveGameResponse>(resp);
}

export async function updateConnectedGameAdmin(
  gameId: string,
  input: GameFormInput,
): Promise<SaveGameResponse> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}`, {
    method: 'PUT',
    headers: await getBearerHeaders(),
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<SaveGameResponse>(resp);
}

export async function rotateGameApiSecretAdmin(
  gameId: string,
): Promise<{ ok: true; oneTimeApiSecret: string; configuration: GameConfigurationRecord }> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}/rotate-secret`, {
    method: 'POST',
    headers: await getBearerHeaders(),
  });
  return parseJsonOrThrow(resp);
}

export async function testConnectedGameAdmin(
  gameId: string,
): Promise<{ ok: true; diagnostic: GameDiagnosticResult; lastTestedAtMs: number }> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}/test`, {
    method: 'POST',
    headers: await getBearerHeaders(),
  });
  return parseJsonOrThrow(resp);
}

export async function updateConnectedGameStatusAdmin(
  gameId: string,
  action: 'activate' | 'deactivate' | 'disconnect',
): Promise<{ ok: true; active: boolean; status: GameConnectionStatus; message: string }> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}/status`, {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify({ action }),
  });
  return parseJsonOrThrow(resp);
}

export async function fetchGameConnectionLogsAdmin(
  gameId: string,
): Promise<{ ok: true; logs: GameConnectionLogRecord[] }> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}/logs`, {
    method: 'GET',
    headers: await getBearerHeaders(),
    cache: 'no-store',
  });
  return parseJsonOrThrow(resp);
}

export async function createAdminTestGameSession(gameId: string): Promise<TestSessionResponse> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}/test-session`, {
    method: 'POST',
    headers: await getBearerHeaders(),
  });
  return parseJsonOrThrow<TestSessionResponse>(resp);
}

export async function revokeGameSessionAdmin(
  sessionId: string,
): Promise<{ ok: true; sessionId: string; status: 'revoked' }> {
  const resp = await fetch(`/api/admin/game-connector/sessions/${encodeURIComponent(sessionId)}/revoke`, {
    method: 'POST',
    headers: await getBearerHeaders(),
  });
  return parseJsonOrThrow(resp);
}

export async function publishConnectedGameAdmin(
  gameId: string,
  patch: GamePublishPatchInput,
): Promise<{
  ok: true;
  game: ConnectedGameRecord;
  published: boolean;
  publishedGame: PublishedGameRecord | null;
  message: string;
}> {
  const resp = await fetch(`/api/admin/game-connector/games/${encodeURIComponent(gameId)}/publish`, {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(resp);
}

export async function sendBridgeEventToServer(params: {
  sessionToken: string;
  origin: string;
  envelope: GameBridgeEnvelope;
}): Promise<{ ok: true; acceptedEvent: string; eventId: string; persisted: boolean; rewardsGranted: boolean }> {
  const resp = await fetch('/api/game-bridge/events', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}
