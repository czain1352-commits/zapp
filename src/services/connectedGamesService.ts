import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  isPublishedGamePlayable,
  type ConnectedGameInviteRecord,
  type ConnectedGameSessionRecord,
  type PublishedGameRecord,
} from '../core/gameConnectorPolicy';

export interface ConnectedGameLaunchResponse {
  ok: true;
  session: ConnectedGameSessionRecord;
  sessionToken: string;
  launchUrl: string;
  role: 'host' | 'guest';
  allowedOrigins?: string[];
  game?: PublishedGameRecord;
}

export class ConnectedGameApiError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ConnectedGameApiError';
    this.status = status;
    this.code = code;
  }
}

async function getBearerHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) throw new ConnectedGameApiError('Please sign in to play Connected Games.', 401);
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function parseJsonOrThrow<T>(resp: Response): Promise<T> {
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new ConnectedGameApiError(
      typeof data.error === 'string' ? data.error : `Request failed (HTTP ${resp.status}).`,
      resp.status,
      typeof data.code === 'string' ? data.code : undefined,
    );
  }
  return data as T;
}

let cachedPublishedGames: PublishedGameRecord[] = [];
let hasPublishedGamesCache = false;
const cachedInvitesByUid = new Map<string, ConnectedGameInviteRecord[]>();

export function getCachedPublishedGames(): PublishedGameRecord[] {
  const nowMs = Date.now();
  return cachedPublishedGames.filter((g) => isPublishedGamePlayable(g, nowMs));
}

export function hasCachedPublishedGames(): boolean {
  return hasPublishedGamesCache;
}

export function getCachedMyGameInvites(uid: string): ConnectedGameInviteRecord[] {
  if (!uid) return [];
  return cachedInvitesByUid.get(uid) || [];
}

export function subscribePublishedGames(
  onData: (games: PublishedGameRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (hasPublishedGamesCache) {
    onData(getCachedPublishedGames());
  }
  const q = query(collection(db, COLLECTIONS.PUBLISHED_GAMES), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const items = snap.docs
        .map((d) => ({ ...(d.data() as PublishedGameRecord), id: d.id }))
        .filter((g) => isPublishedGamePlayable(g, nowMs))
        .sort((a, b) => {
          if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
          return (b.publishedAtMs || 0) - (a.publishedAtMs || 0);
        });
      cachedPublishedGames = items;
      hasPublishedGamesCache = true;
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, COLLECTIONS.PUBLISHED_GAMES);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error('Unable to load Connected Games.'));
      }
    },
  );
}

export function subscribePublishedGame(
  gameId: string,
  onData: (game: PublishedGameRecord | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const ref = doc(db, COLLECTIONS.PUBLISHED_GAMES, gameId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = { ...(snap.data() as PublishedGameRecord), id: snap.id };
      onData(isPublishedGamePlayable(data) ? data : null);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `${COLLECTIONS.PUBLISHED_GAMES}/${gameId}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error('Lost connection to game availability.'));
      }
    },
  );
}

export function subscribeMyGameInvites(
  uid: string,
  onData: (invites: ConnectedGameInviteRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!uid) return () => {};
  const cached = cachedInvitesByUid.get(uid);
  if (cached) {
    onData(cached);
  }
  const q = query(
    collection(db, COLLECTIONS.CONNECTED_GAME_INVITES),
    where('toUid', '==', uid),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const items = snap.docs
        .map((d) => ({ ...(d.data() as ConnectedGameInviteRecord), id: d.id }))
        .map((inv) =>
          inv.status === 'pending' && inv.expiresAtMs > 0 && inv.expiresAtMs <= nowMs
            ? { ...inv, status: 'expired' as const }
            : inv,
        )
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      cachedInvitesByUid.set(uid, items);
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, COLLECTIONS.CONNECTED_GAME_INVITES);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error('Unable to load game invitations.'));
      }
    },
  );
}

export function subscribeSessionInvites(
  sessionId: string,
  onData: (invites: ConnectedGameInviteRecord[]) => void,
): Unsubscribe {
  if (!sessionId) return () => {};
  const q = query(
    collection(db, COLLECTIONS.CONNECTED_GAME_INVITES),
    where('sessionId', '==', sessionId),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const items = snap.docs
        .map((d) => ({ ...(d.data() as ConnectedGameInviteRecord), id: d.id }))
        .map((inv) =>
          inv.status === 'pending' && inv.expiresAtMs > 0 && inv.expiresAtMs <= nowMs
            ? { ...inv, status: 'expired' as const }
            : inv,
        )
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, COLLECTIONS.CONNECTED_GAME_INVITES);
      } catch {
        // Non-fatal in lobby invite list
      }
    },
  );
}

export function subscribeGameSession(
  sessionId: string,
  onData: (session: ConnectedGameSessionRecord | null) => void,
): Unsubscribe {
  if (!sessionId) return () => {};
  const ref = doc(db, COLLECTIONS.CONNECTED_GAME_SESSIONS, sessionId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as ConnectedGameSessionRecord), id: snap.id });
    },
    () => {
      // Non-fatal; API enforces session authorization
    },
  );
}

export async function createConnectedGameSession(params: {
  gameId: string;
  multiplayer: boolean;
  hostName: string;
}): Promise<ConnectedGameLaunchResponse> {
  const resp = await fetch('/api/connected-games/sessions', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<ConnectedGameLaunchResponse>(resp);
}

export async function inviteFriendsToGameSession(params: {
  sessionId: string;
  toUids: string[];
  fromName: string;
  friendNames: Record<string, string>;
}): Promise<{ ok: true; invites: ConnectedGameInviteRecord[]; invitedUids: string[] }> {
  const resp = await fetch(
    `/api/connected-games/sessions/${encodeURIComponent(params.sessionId)}/invite`,
    {
      method: 'POST',
      headers: await getBearerHeaders(),
      body: JSON.stringify({
        toUids: params.toUids,
        fromName: params.fromName,
        friendNames: params.friendNames,
      }),
    },
  );
  return parseJsonOrThrow(resp);
}

export async function respondToGameInvite(params: {
  inviteId: string;
  action: 'accept' | 'decline';
}): Promise<{ ok: true; status: 'accepted' | 'declined'; sessionId: string; gameId: string }> {
  const resp = await fetch(
    `/api/connected-games/invites/${encodeURIComponent(params.inviteId)}/respond`,
    {
      method: 'POST',
      headers: await getBearerHeaders(),
      body: JSON.stringify({ action: params.action }),
    },
  );
  return parseJsonOrThrow(resp);
}

export async function joinConnectedGameSession(
  sessionId: string,
): Promise<ConnectedGameLaunchResponse> {
  const resp = await fetch(
    `/api/connected-games/sessions/${encodeURIComponent(sessionId)}/join`,
    {
      method: 'POST',
      headers: await getBearerHeaders(),
    },
  );
  return parseJsonOrThrow<ConnectedGameLaunchResponse>(resp);
}

export async function leaveConnectedGameSession(
  sessionId: string,
): Promise<{ ok: true; sessionId: string; status: string; participantUids: string[] }> {
  const resp = await fetch(
    `/api/connected-games/sessions/${encodeURIComponent(sessionId)}/leave`,
    {
      method: 'POST',
      headers: await getBearerHeaders(),
    },
  );
  return parseJsonOrThrow(resp);
}
