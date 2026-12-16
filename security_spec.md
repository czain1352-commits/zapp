# Zapp Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: User email addresses and FCM tokens live exclusively in `/users/{userId}/private/account` and are readable/writable only by `request.auth.uid == userId`. Public profiles in `/users/{userId}` contain zero PII.
2. **Username Uniqueness**: `/usernames/{username}` enforces lowercase alphanumeric/underscore IDs (3-30 chars), unique creation (`!exists(...)`), and owner-only deletion.
3. **Friend Request Integrity**: A user can only send a friend request where `fromUid == request.auth.uid`, `toUid != request.auth.uid`, and `status == 'pending'`. Only the recipient can set `status` to `'accepted'` or `'declined'`.
4. **Chat Membership Gate**: A user can only read, list, or write `/chats/{chatId}`, `/chats/{chatId}/messages/*`, and `/chats/{chatId}/typing/*` if `request.auth.uid in get(.../chats/{chatId}).data.members`.
5. **Room Membership & Admin Gate**: Only room members (`request.auth.uid in room.members`) can access room messages, voice calls, WebRTC signals, mini-games, scores, weekly summaries, and custom loser tasks. Only `room.adminUid` can add/remove members or rename/delete the room.
6. **Terminal Game Locking**: Once a game session reaches `status == 'finished'`, no further updates are permitted.
7. **Strict Timestamps & Keys**: Every creation checks `createdAt == request.time`, updates check `updatedAt == request.time` and `affectedKeys().hasOnly(...)`, and every string/list enforces bounded `.size()` limits.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Unauthenticated client attempts `get(/users/alice)`.
2. **PII Cross-User Read**: Authenticated `bob` attempts `get(/users/alice/private/account)`.
3. **Shadow Field Injection on Profile**: Authenticated `alice` writes `{ uid: 'alice', ..., isAdmin: true }` to `/users/alice`.
4. **Username Hijack**: Authenticated `bob` creates `/usernames/alice` with `{ uid: 'alice' }` or overwrites an existing claim.
5. **Friend Request Self-Send / Spoof**: `bob` creates `/friendRequests/alice_bob` with `fromUid: 'alice'` or `status: 'accepted'`.
6. **Chat Eavesdropper**: `charlie` (not in `members`) attempts `get` or `list` on `/chats/alice_bob/messages`.
7. **Message Impersonation**: `bob` creates a message in `/chats/alice_bob/messages` with `senderUid: 'alice'`.
8. **Message Edit After Send**: `bob` attempts to modify `text` on an existing non-deleted message without setting `deleted: true`.
9. **Non-Admin Room Takeover**: Room member `bob` attempts to update `members` or `adminUid` on `/rooms/room1` where `adminUid == 'alice'`.
10. **Game Post-Finish Tampering**: Member `bob` updates `scores` on `/rooms/room1/games/g1` when `resource.data.status == 'finished'`.
11. **Oversized ID / Denial-of-Wallet Payload**: Attacker writes a 2000-character document ID or a 10,000-character `bio` field.
12. **Blanket Collection Scrape**: Attacker runs an unrestricted `list` query on `/friendRequests` without filtering by their UID.
