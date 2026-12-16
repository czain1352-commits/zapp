# Zapp Firestore Security Specification

## 1. Data Invariants
1. **PII & Privacy Isolation**: User email addresses and FCM tokens live exclusively in `/users/{userId}/private/account` (`isOwner(userId)` only). Call privacy policies (`callPrivacy`, `silenceUnknownCallers`, `relayOnlyIce`) live exclusively in `/users/{userId}/privacy/call` (`isOwner(userId)` only), preventing unauthorized users from reading a user's privacy settings or online availability.
2. **Username Uniqueness**: `/usernames/{username}` enforces lowercase alphanumeric/underscore IDs (3-30 chars), unique creation (`!exists(...)`), and owner-only deletion.
3. **Friend Request & Block Integrity**: A user can only send a friend request where `fromUid == request.auth.uid`, `toUid != request.auth.uid`, `status == 'pending'`, and neither user has blocked the other (`/users/{uid}/blocked/{otherUid}`). Only the recipient can set `status` to `'accepted'` or `'declined'`.
4. **Chat Membership & Block Gate**: A user can only read, list, or write `/chats/{chatId}`, `/chats/{chatId}/messages/*`, and `/chats/{chatId}/typing/*` if `request.auth.uid in chat.members` and neither chat member has blocked the other when creating threads or sending messages.
5. **Friends-Only Calling & Call Privacy Enforcement**: Creating a call in `/directCalls/{callId}` requires:
   - `callerUid == request.auth.uid`, `status == 'ringing'`, valid `chatId == sortedPairId(callerUid, calleeUid)`.
   - Neither participant has blocked the other (`!isBlockedEither`).
   - Callee's `/users/{calleeUid}/privacy/call` policy permits the caller (defaulting to **Friends Only** when unset — verifying `/users/{calleeUid}/friends/{callerUid}` exists — and strictly denying all incoming calls when `callPrivacy == 'nobody'`).
6. **Direct Call Transition & State Integrity**: Only `calleeUid` can transition a `'ringing'` call to `'accepted'`, `'declined'`, or `'busy'`. Only `callerUid` may update `callerMuted`/`callerVideo`, and only `calleeUid` may update `calleeMuted`/`calleeVideo`. Terminal states (`declined`, `missed`, `busy`, `ended`, `failed`) lock the document against further mutation.
7. **Secure Group Calls & Room Membership**: Only current room members (`request.auth.uid in room.members`) not blocked by `room.adminUid` can join `/rooms/{roomId}/call/{uid}` or exchange `/rooms/{roomId}/signals/{signalId}` (and signal recipients `toUid` must also belong to `room.members`).
8. **Immutable Abuse Reports**: `/reports/{reportId}` allows authenticated users to submit reports (`reporterUid == request.auth.uid`, `reportedUid != reporterUid`, `status == 'submitted'`), readable only by the reporter and immutable (`update, delete: false`).
9. **Terminal Game Locking & Strict Keys**: Finished games reject writes, every document validates exact keys, types, bounded string/array lengths, valid IDs, and server timestamps.
10. **Shared Virtual World Authorization**: `/directCalls/{callId}/sharedWorld/session` and `/rooms/{roomId}/sharedWorld/session` allow access exclusively to authorized, non-blocked members of the parent call/room (`isDirectCallMember(callId)` / `isRoomMember(roomId)`), require server timestamps, bound camera/lighting ranges, preserve immutable `createdAt`, prevent `hostUid` hijacking while active, and reject custom shadow fields.

## 2. Attack Payloads & Verification Matrix (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile / Call Read**: Unauthenticated client attempts `get(/users/alice)` or `list(/directCalls)`.
2. **PII & Privacy Settings Cross-User Read**: Authenticated `bob` attempts `get(/users/alice/private/account)` or `get(/users/alice/privacy/call)`.
3. **Call from Blocked User**: `bob` (present in `/users/alice/blocked/bob`) attempts `create(/directCalls/dc1)` with `calleeUid: 'alice'`.
4. **Call from Non-Friend (Default Friends Only)**: Non-friend `charlie` attempts `create(/directCalls/dc2)` targeting `alice` (whose privacy is `'friends'` or unset).
5. **Call When Privacy Is Nobody**: Friend `bob` attempts `create(/directCalls/dc3)` targeting `alice` when `alice` set `callPrivacy: 'nobody'`.
6. **Caller Spoofing Call Acceptance**: `caller` attempts `update(/directCalls/dc4)` to set `status: 'accepted'` or flip `calleeVideo: true`.
7. **Unauthorized Group Call Join / Signal**: Non-member `charlie` attempts `create(/rooms/room1/call/charlie)` or `create(/rooms/room1/signals/s1)` targeting a room member.
8. **Cross-User Call / Signal Snooping**: `charlie` attempts `get`/`list` on `/directCalls/{callId}` or `/directCalls/{callId}/signals`.
9. **Blocked User Message / Friend Request Spam**: Blocked user `bob` attempts `create(/chats/alice_bob/messages/m1)` or `create(/friendRequests/alice_bob)`.
10. **Abuse Report Spoof / Tampering**: `bob` submits report with `reporterUid: 'alice'` or attempts to update/delete `/reports/{id}` or read someone else's report.
11. **Non-Admin Room Takeover**: Room member `bob` updates `members` or `adminUid` on `/rooms/room1` where `adminUid == 'alice'`.
12. **Oversized ID / Payload Exhaustion**: Attacker writes a 2000-char ID, oversized SDP (`>16000`), or shadow fields (`isAdmin: true`).
13. **Unauthorized Shared World Hijack / Media Injection**: Non-member `charlie` attempts `get`/`create` on `/directCalls/dc1/sharedWorld/session` or `/rooms/room1/sharedWorld/session`, or participant sends oversized brightness/camera values or `customImageDataUrl` shadow field.
