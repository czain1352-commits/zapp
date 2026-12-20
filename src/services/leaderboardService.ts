import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { getIsoWeekId, getPreviousIsoWeekId } from '../core/utils';
import { AppUser, PlayerWeeklyScore, WeeklySummary } from '../models/types';

export function subscribeWeeklyScores(
  roomId: string,
  weekId: string,
  onData: (scores: PlayerWeeklyScore[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.SCORES}/${weekId}/${COLLECTIONS.PLAYERS}`;
  const q = query(
    collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.SCORES, weekId, COLLECTIONS.PLAYERS),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as PlayerWeeklyScore);
      list.sort((a, b) => b.points - a.points || b.laughReactionsReceived - a.laughReactionsReceived);
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeWeeklySummaries(
  roomId: string,
  onData: (summaries: WeeklySummary[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.WEEKLY_SUMMARIES}`;
  const q = query(
    collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.WEEKLY_SUMMARIES),
    limit(12),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as WeeklySummary);
      list.sort((a, b) => b.weekId.localeCompare(a.weekId));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function adjustPlayerStat(
  roomId: string,
  uid: string,
  delta: { points?: number; laughReactionsReceived?: number; messagesSent?: number },
): Promise<void> {
  const weekId = getIsoWeekId();
  const ref = doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.SCORES, weekId, COLLECTIONS.PLAYERS, uid);
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.SCORES}/${weekId}/${COLLECTIONS.PLAYERS}/${uid}`;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const ptsDelta = Math.max(-1000, Math.min(1000, Math.round(delta.points || 0)));
      const laughDelta = Math.max(-1, Math.min(1, Math.round(delta.laughReactionsReceived || 0)));
      const msgDelta = Math.max(0, Math.min(1, Math.round(delta.messagesSent || 0)));
      if (!snap.exists()) {
        tx.set(ref, {
          uid,
          points: Math.max(0, ptsDelta),
          laughReactionsReceived: Math.max(0, laughDelta),
          messagesSent: Math.max(0, msgDelta),
          updatedAt: serverTimestamp(),
        });
      } else {
        const current = snap.data() as PlayerWeeklyScore;
        tx.update(ref, {
          points: Math.max(0, Math.min(1_000_000, current.points + ptsDelta)),
          laughReactionsReceived: Math.max(
            0,
            Math.min(1_000_000, current.laughReactionsReceived + laughDelta),
          ),
          messagesSent: Math.max(0, Math.min(1_000_000, current.messagesSent + msgDelta)),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Free-tier client-side weekly summary computation:
 * When the first member opens a room after a week ends, checks if last week's
 * summary exists; if scores exist and no summary was posted yet, computes
 * champion, funniest, and most active players and posts an announcement atomically.
 */
export async function ensurePreviousWeekSummaryPosted(
  roomId: string,
  actingUid: string,
  usersMap: Record<string, AppUser>,
): Promise<void> {
  const prevWeekId = getPreviousIsoWeekId();
  const summaryRef = doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.WEEKLY_SUMMARIES, prevWeekId);
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.WEEKLY_SUMMARIES}/${prevWeekId}`;

  try {
    const summarySnap = await getDoc(summaryRef);
    if (summarySnap.exists()) return;

    const scoresSnap = await getDocs(
      query(
        collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.SCORES, prevWeekId, COLLECTIONS.PLAYERS),
        limit(50),
      ),
    );
    if (scoresSnap.empty) return;

    const scores = scoresSnap.docs.map((d) => d.data() as PlayerWeeklyScore);
    const byPoints = [...scores].sort((a, b) => b.points - a.points);
    const byLaughs = [...scores].sort((a, b) => b.laughReactionsReceived - a.laughReactionsReceived);
    const byMessages = [...scores].sort((a, b) => b.messagesSent - a.messagesSent);

    const championUid = byPoints[0]?.uid || '';
    const funniestUid = byLaughs[0]?.uid || '';
    const mostActiveUid = byMessages[0]?.uid || '';

    const nameOf = (uid: string) => usersMap[uid]?.displayName || 'A room member';
    const summaryText = `Weekly Wrap-Up (${prevWeekId}): Champion — ${nameOf(championUid)} (${byPoints[0]?.points || 0} pts) · Funniest — ${nameOf(funniestUid)} (${byLaughs[0]?.laughReactionsReceived || 0} laughs) · Most Active — ${nameOf(mostActiveUid)} (${byMessages[0]?.messagesSent || 0} msgs).`;

    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.set(summaryRef, {
      weekId: prevWeekId,
      championUid,
      funniestUid,
      mostActiveUid,
      postedAt: now,
    });

    const msgRef = doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES, `summary_${prevWeekId}`);
    batch.set(msgRef, {
      text: summaryText,
      senderUid: actingUid,
      time: now,
      seenBy: [actingUid],
      reactions: {},
      deleted: false,
      isSystem: true,
    });

    await batch.commit();
  } catch {
    // Ignore race condition if two members open the room simultaneously
  }
}
