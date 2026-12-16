import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { sortedPairId } from '../core/utils';
import { FriendLink, FriendRequest } from '../models/types';

export function subscribeFriends(
  uid: string,
  onData: (friends: FriendLink[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}/${COLLECTIONS.FRIENDS}`;
  const q = query(collection(db, COLLECTIONS.USERS, uid, COLLECTIONS.FRIENDS), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as FriendLink));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeIncomingRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.FRIEND_REQUESTS;
  const q = query(
    collection(db, COLLECTIONS.FRIEND_REQUESTS),
    where('toUid', '==', uid),
    where('status', '==', 'pending'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FriendRequest, 'id'>),
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeOutgoingRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.FRIEND_REQUESTS;
  const q = query(
    collection(db, COLLECTIONS.FRIEND_REQUESTS),
    where('fromUid', '==', uid),
    where('status', '==', 'pending'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FriendRequest, 'id'>),
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function sendFriendRequest(fromUid: string, toUid: string): Promise<void> {
  const pairId = sortedPairId(fromUid, toUid);
  const path = `${COLLECTIONS.FRIEND_REQUESTS}/${pairId}`;
  try {
    const existing = await getDoc(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId));
    if (existing.exists()) {
      const data = existing.data() as Omit<FriendRequest, 'id'>;
      if (data.status === 'pending') {
        throw new Error('A friend request is already pending.');
      }
      if (data.status === 'accepted') {
        throw new Error('You are already friends.');
      }
      if (data.fromUid === fromUid) {
        await updateDoc(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId), {
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
        return;
      }
      // If the other user had a declined request, delete and recreate cleanly
      const batch = writeBatch(db);
      batch.delete(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId));
      batch.set(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId), {
        fromUid,
        toUid,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }

    await setDoc(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId), {
      fromUid,
      toUid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('friends'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acceptFriendRequest(request: FriendRequest): Promise<void> {
  const pairId = sortedPairId(request.fromUid, request.toUid);
  const path = `${COLLECTIONS.FRIEND_REQUESTS}/${pairId}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId), {
    status: 'accepted',
    updatedAt: now,
  });

  batch.set(doc(db, COLLECTIONS.USERS, request.toUid, COLLECTIONS.FRIENDS, request.fromUid), {
    friendUid: request.fromUid,
    since: now,
  });

  batch.set(doc(db, COLLECTIONS.USERS, request.fromUid, COLLECTIONS.FRIENDS, request.toUid), {
    friendUid: request.toUid,
    since: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function declineFriendRequest(request: FriendRequest): Promise<void> {
  const pairId = sortedPairId(request.fromUid, request.toUid);
  const path = `${COLLECTIONS.FRIEND_REQUESTS}/${pairId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriend(myUid: string, friendUid: string): Promise<void> {
  const pairId = sortedPairId(myUid, friendUid);
  const path = `${COLLECTIONS.USERS}/${myUid}/${COLLECTIONS.FRIENDS}/${friendUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, COLLECTIONS.USERS, myUid, COLLECTIONS.FRIENDS, friendUid));
  batch.delete(doc(db, COLLECTIONS.USERS, friendUid, COLLECTIONS.FRIENDS, myUid));
  batch.delete(doc(db, COLLECTIONS.FRIEND_REQUESTS, pairId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
