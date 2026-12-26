import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { ROOM_ICONS } from '../../core/constants';
import { AppUser, HangoutRoom } from '../../models/types';
import { recordAdminAuditLog } from '../../services/adminAuthService';
import {
  createHangoutRoom,
  deleteHangoutRoom,
  subscribeAllRoomsAdmin,
  updateRoomDetails,
  updateRoomMembers,
} from '../../services/roomService';
import {
  fetchUsersMap,
  listDirectoryUsers,
  searchUsersByUsername,
} from '../../services/userService';
import { RoomIconBadge, UserAvatar } from '../../components/UserAvatar';
import { GlassSurface, NeonPillButton } from '../../components/ui';

function formatRoomTime(room: HangoutRoom): string {
  const ms = room.updatedAt?.toMillis?.() || room.createdAt?.toMillis?.() || 0;
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function userLabel(uid: string, usersMap: Record<string, AppUser>): string {
  const u = usersMap[uid];
  return u?.displayName || u?.username || `${uid.slice(0, 10)}…`;
}

export const AdminRoomsPanel: React.FC<{
  currentUser: AppUser;
  onOpenRoom?: (roomId: string) => void;
  onRefreshAudit?: () => void;
  onNotify?: (msg: string) => void;
}> = ({ currentUser, onOpenRoom, onRefreshAudit, onNotify }) => {
  const [rooms, setRooms] = useState<HangoutRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [usersMap, setUsersMap] = useState<Record<string, AppUser>>({});
  const fetchedUidsRef = useRef<Set<string>>(new Set());
  const [directoryUsers, setDirectoryUsers] = useState<AppUser[]>([]);
  const [filterText, setFilterText] = useState('');

  // Create form state
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState<string>(ROOM_ICONS[0].id);
  const [newMemberUids, setNewMemberUids] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Edit room details state
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState<string>(ROOM_ICONS[0].id);

  // Member management state
  const [membersRoomId, setMembersRoomId] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberSearchResults, setMemberSearchResults] = useState<AppUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [manualUid, setManualUid] = useState('');

  // Inline delete confirmation state (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAllRoomsAdmin((list) => {
      setRooms(list);
      setLoading(false);
    }, 100);
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    void listDirectoryUsers(currentUser.uid, 20).then((users) => {
      if (!active) return;
      setDirectoryUsers(users);
      setUsersMap((prev) => {
        const next = { ...prev, [currentUser.uid]: currentUser };
        for (const u of users) next[u.uid] = u;
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [currentUser]);

  useEffect(() => {
    const uidsToFetch = new Set<string>();
    for (const r of rooms) {
      if (r.adminUid && !fetchedUidsRef.current.has(r.adminUid)) uidsToFetch.add(r.adminUid);
      for (const m of r.members || []) {
        if (m && !fetchedUidsRef.current.has(m)) uidsToFetch.add(m);
      }
    }
    if (uidsToFetch.size === 0) return;
    const batch = Array.from(uidsToFetch).slice(0, 60);
    for (const uid of batch) fetchedUidsRef.current.add(uid);
    let active = true;
    void fetchUsersMap(batch).then((fetched) => {
      if (!active || Object.keys(fetched).length === 0) return;
      setUsersMap((prev) => ({ ...prev, ...fetched }));
    });
    return () => {
      active = false;
    };
  }, [rooms]);

  useEffect(() => {
    const q = memberQuery.trim();
    if (!q) {
      setMemberSearchResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setSearchingUsers(true);
      void searchUsersByUsername(q, '')
        .then((res) => {
          if (!active) return;
          setMemberSearchResults(res);
          setUsersMap((prev) => {
            const next = { ...prev };
            for (const u of res) next[u.uid] = u;
            return next;
          });
        })
        .catch(() => {
          if (active) setMemberSearchResults([]);
        })
        .finally(() => {
          if (active) setSearchingUsers(false);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [memberQuery]);

  const stats = useMemo(() => {
    const totalRooms = rooms.length;
    const totalMemberships = rooms.reduce((sum, r) => sum + (r.members?.length || 0), 0);
    const avgMembers = totalRooms > 0 ? (totalMemberships / totalRooms).toFixed(1) : '0.0';
    return { totalRooms, totalMemberships, avgMembers };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => {
      const creatorName = userLabel(r.adminUid, usersMap).toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.adminUid.toLowerCase().includes(q) ||
        creatorName.includes(q)
      );
    });
  }, [rooms, filterText, usersMap]);

  const toggleNewMember = (uid: string) => {
    setNewMemberUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid].slice(0, 49),
    );
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName || creating) return;
    setCreating(true);
    try {
      const roomId = await createHangoutRoom({
        name: cleanName,
        icon: newIcon,
        adminUid: currentUser.uid,
        memberUids: newMemberUids,
      });
      await recordAdminAuditLog({
        action: 'room_created',
        targetType: 'room',
        targetId: roomId,
        summary: `Created room "${cleanName.slice(0, 60)}" with ${newMemberUids.length + 1} member(s)`,
      }).catch(() => {});
      setNewName('');
      setNewIcon(ROOM_ICONS[0].id);
      setNewMemberUids([]);
      onRefreshAudit?.();
      onNotify?.(`Room "${cleanName}" created.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setCreating(false);
    }
  };

  const startEditRoom = (room: HangoutRoom) => {
    setEditingRoomId(room.id);
    setEditName(room.name);
    setEditIcon(room.icon || ROOM_ICONS[0].id);
  };

  const handleSaveRoomEdit = async (room: HangoutRoom) => {
    const cleanName = editName.trim().slice(0, 60);
    if (!cleanName) {
      onNotify?.('Room name cannot be empty.');
      return;
    }
    const key = `edit_${room.id}`;
    setBusyKey(key);
    try {
      await updateRoomDetails(room.id, cleanName, editIcon);
      await recordAdminAuditLog({
        action: 'room_updated',
        targetType: 'room',
        targetId: room.id,
        summary: `Updated room "${room.name}" to "${cleanName}" (${editIcon})`,
      }).catch(() => {});
      setEditingRoomId(null);
      onRefreshAudit?.();
      onNotify?.('Room updated.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update room.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddMember = async (room: HangoutRoom, uidToAdd: string) => {
    const cleanUid = uidToAdd.trim();
    if (!cleanUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
      onNotify?.('Enter a valid user UID.');
      return;
    }
    if (room.members.includes(cleanUid)) {
      onNotify?.('User is already in this room.');
      return;
    }
    if (room.members.length >= 50) {
      onNotify?.('Room is at the maximum limit of 50 members.');
      return;
    }
    const key = `mem_${room.id}`;
    setBusyKey(key);
    try {
      // Keep room creator first so Firestore isValidRoom invariants always hold.
      const nextMembers = Array.from(new Set([room.adminUid, ...room.members, cleanUid])).slice(0, 50);
      await updateRoomMembers(room.id, nextMembers);
      await recordAdminAuditLog({
        action: 'room_member_added',
        targetType: 'room',
        targetId: room.id,
        summary: `Added ${cleanUid} to room "${room.name}"`,
      }).catch(() => {});
      setManualUid('');
      onRefreshAudit?.();
      onNotify?.(`Added ${userLabel(cleanUid, usersMap)} to "${room.name}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not add member.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveMember = async (room: HangoutRoom, uidToRemove: string) => {
    if (uidToRemove === room.adminUid) {
      onNotify?.('Room creator cannot be removed from the room.');
      return;
    }
    const key = `mem_${room.id}`;
    setBusyKey(key);
    try {
      const nextMembers = Array.from(
        new Set([room.adminUid, ...room.members.filter((m) => m !== uidToRemove)]),
      ).slice(0, 50);
      await updateRoomMembers(room.id, nextMembers);
      await recordAdminAuditLog({
        action: 'room_member_removed',
        targetType: 'room',
        targetId: room.id,
        summary: `Removed ${uidToRemove} from room "${room.name}"`,
      }).catch(() => {});
      onRefreshAudit?.();
      onNotify?.(`Removed ${userLabel(uidToRemove, usersMap)} from "${room.name}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not remove member.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRoom = async (room: HangoutRoom) => {
    const key = `del_${room.id}`;
    setBusyKey(key);
    try {
      await deleteHangoutRoom(room.id);
      await recordAdminAuditLog({
        action: 'room_deleted',
        targetType: 'room',
        targetId: room.id,
        summary: `Deleted room "${room.name}" (${room.members.length} member(s))`,
      }).catch(() => {});
      setConfirmDeleteId(null);
      if (membersRoomId === room.id) setMembersRoomId(null);
      if (editingRoomId === room.id) setEditingRoomId(null);
      onRefreshAudit?.();
      onNotify?.(`Deleted room "${room.name}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not delete room.');
    } finally {
      setBusyKey(null);
    }
  };

  const candidateUsers = memberQuery.trim() ? memberSearchResults : directoryUsers;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold inline-flex items-center gap-2">
            <UsersRound className="w-5 h-5 zapp-icon-accent" />
            <span>Rooms Management</span>
          </h2>
          <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
            Create rooms, edit details, manage members, and moderate all groups across Zapp.
          </p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassSurface variant="base" radius="2xl" padding="md" className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--zapp-muted)]">
            Total Rooms
          </p>
          <p className="text-2xl font-bold tabular-nums">{stats.totalRooms}</p>
        </GlassSurface>
        <GlassSurface variant="base" radius="2xl" padding="md" className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--zapp-muted)]">
            Total Memberships
          </p>
          <p className="text-2xl font-bold tabular-nums">{stats.totalMemberships}</p>
        </GlassSurface>
        <GlassSurface variant="base" radius="2xl" padding="md" className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--zapp-muted)]">
            Avg Members / Room
          </p>
          <p className="text-2xl font-bold tabular-nums">{stats.avgMembers}</p>
        </GlassSurface>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Create Room Form */}
        <form
          onSubmit={(e) => void handleCreateRoom(e)}
          className="lg:col-span-2 zapp-glass-elevated border border-[var(--zapp-border)] rounded-3xl p-5 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold inline-flex items-center gap-2">
              <Plus className="w-4 h-4 zapp-icon-accent" />
              <span>Create New Room</span>
            </h3>
            <RoomIconBadge icon={newIcon} size="sm" />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-[var(--zapp-muted)]">
              Room Name
            </label>
            <input
              type="text"
              required
              maxLength={60}
              placeholder="e.g. Weekend Lounge"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-[var(--zapp-muted)]">
              Room Icon
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ROOM_ICONS.map((icon) => {
                const active = newIcon === icon.id;
                return (
                  <button
                    key={icon.id}
                    type="button"
                    onClick={() => setNewIcon(icon.id)}
                    className={`flex items-center gap-2 p-2 rounded-xl border text-left transition ${
                      active
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10'
                        : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/40'
                    }`}
                  >
                    <RoomIconBadge icon={icon.id} size="sm" />
                    <span className="text-[11px] font-medium truncate">{icon.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-[var(--zapp-muted)]">
                Initial Members (optional)
              </label>
              <span className="text-[11px] text-[var(--zapp-muted)] tabular-nums">
                {newMemberUids.length + 1} selected
              </span>
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
              {directoryUsers.length === 0 ? (
                <p className="text-[11px] text-[var(--zapp-muted)] py-2">
                  You can add more members after creating the room.
                </p>
              ) : (
                directoryUsers.map((u) => {
                  const selected = newMemberUids.includes(u.uid);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => toggleNewMember(u.uid)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition ${
                        selected
                          ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10'
                          : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/40'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <UserAvatar photoUrl={u.photoUrl} name={u.displayName || u.username} size="sm" />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium truncate">{u.displayName}</span>
                          <span className="block text-[10px] text-[var(--zapp-muted)] truncate">
                            @{u.username}
                          </span>
                        </span>
                      </span>
                      {selected ? (
                        <Check className="w-4 h-4 zapp-icon-accent shrink-0" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-[var(--zapp-muted)] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <NeonPillButton
            type="submit"
            variant="primary"
            size="md"
            disabled={creating || !newName.trim()}
            leadingIcon={<Plus className="w-4 h-4" />}
            className="w-full justify-center"
          >
            {creating ? 'Creating Room…' : 'Create Room'}
          </NeonPillButton>
        </form>

        {/* All Rooms Directory */}
        <GlassSurface variant="base" radius="3xl" padding="none" className="lg:col-span-3 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">
              All Rooms ({filteredRooms.length}
              {filterText.trim() ? ` of ${rooms.length}` : ''})
            </h3>
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--zapp-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search name, creator, ID…"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="zapp-input w-full h-9 pl-8 pr-3 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-[var(--zapp-border)] max-h-[680px] overflow-y-auto">
            {loading ? (
              <p className="p-8 text-xs text-[var(--zapp-muted)] text-center">Loading rooms…</p>
            ) : filteredRooms.length === 0 ? (
              <p className="p-8 text-xs text-[var(--zapp-muted)] text-center">
                {rooms.length === 0
                  ? 'No rooms exist yet. Create the first room on the left.'
                  : 'No rooms match your search.'}
              </p>
            ) : (
              filteredRooms.map((room) => {
                const isEditing = editingRoomId === room.id;
                const isManagingMembers = membersRoomId === room.id;
                const isConfirmingDelete = confirmDeleteId === room.id;
                const canOpen = Boolean(onOpenRoom && room.members.includes(currentUser.uid));

                return (
                  <div key={room.id} className="p-4 space-y-3">
                    {/* Main Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <RoomIconBadge icon={room.icon} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">{room.name}</p>
                          <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                            {room.members.length} member{room.members.length === 1 ? '' : 's'} · Creator:{' '}
                            {userLabel(room.adminUid, usersMap)} · {formatRoomTime(room)}
                          </p>
                          <p className="text-[10px] font-mono text-[var(--zapp-muted)] truncate">
                            ID: {room.id}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canOpen && (
                          <button
                            type="button"
                            onClick={() => onOpenRoom?.(room.id)}
                            title="Open room"
                            className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-xs inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMembersRoomId(isManagingMembers ? null : room.id);
                            setMemberQuery('');
                            setManualUid('');
                          }}
                          title="Manage members"
                          className={`zapp-btn-secondary h-8 px-2.5 rounded-lg text-xs inline-flex items-center gap-1 ${
                            isManagingMembers ? 'border-[var(--zapp-primary)] text-[var(--zapp-primary)]' : ''
                          }`}
                        >
                          <UsersRound className="w-3.5 h-3.5" />
                          <span>Members</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingRoomId(null) : startEditRoom(room))}
                          title="Edit room"
                          aria-label="Edit room"
                          className="zapp-btn-secondary h-8 w-8 rounded-lg inline-flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!isConfirmingDelete ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(room.id)}
                            title="Delete room"
                            aria-label="Delete room"
                            className="zapp-btn-secondary h-8 w-8 rounded-lg inline-flex items-center justify-center text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyKey === `del_${room.id}`}
                              onClick={() => void handleDeleteRoom(room)}
                              className="h-8 px-2.5 rounded-lg text-[11px] font-semibold bg-rose-600 text-white disabled:opacity-50"
                            >
                              {busyKey === `del_${room.id}` ? 'Deleting…' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label="Cancel delete"
                              className="zapp-btn-secondary h-8 w-8 rounded-lg inline-flex items-center justify-center"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Inline Edit Details */}
                    {isEditing && (
                      <div className="p-3 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]/40 space-y-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={60}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Room name"
                            className="zapp-input flex-1 h-9 px-3 rounded-xl text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `edit_${room.id}` || !editName.trim()}
                            onClick={() => void handleSaveRoomEdit(room)}
                            className="zapp-btn-primary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRoomId(null)}
                            className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ROOM_ICONS.map((icon) => (
                            <button
                              key={icon.id}
                              type="button"
                              onClick={() => setEditIcon(icon.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-medium ${
                                editIcon === icon.id
                                  ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10'
                                  : 'border-[var(--zapp-border)]'
                              }`}
                            >
                              <RoomIconBadge icon={icon.id} size="sm" />
                              <span>{icon.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Inline Member Manager */}
                    {isManagingMembers && (
                      <div className="p-3.5 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]/40 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold">
                            Room Members ({room.members.length}/50)
                          </h4>
                          <button
                            type="button"
                            onClick={() => setMembersRoomId(null)}
                            className="text-[11px] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] inline-flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" /> Close
                          </button>
                        </div>

                        {/* Current Members */}
                        <div className="flex flex-wrap gap-2">
                          {room.members.map((uid) => {
                            const isCreator = uid === room.adminUid;
                            return (
                              <div
                                key={uid}
                                className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-full border border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70 text-xs"
                              >
                                <UserAvatar
                                  photoUrl={usersMap[uid]?.photoUrl}
                                  name={userLabel(uid, usersMap)}
                                  size="sm"
                                />
                                <span className="max-w-[140px] truncate font-medium">
                                  {userLabel(uid, usersMap)}
                                </span>
                                {isCreator ? (
                                  <span className="text-[10px] font-semibold text-[var(--zapp-primary)]">
                                    Creator
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyKey === `mem_${room.id}`}
                                    onClick={() => void handleRemoveMember(room, uid)}
                                    title="Remove member"
                                    aria-label={`Remove ${userLabel(uid, usersMap)}`}
                                    className="text-rose-500 hover:opacity-80 disabled:opacity-40"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Add Member by Search or UID */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[var(--zapp-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              placeholder="Search username to add…"
                              value={memberQuery}
                              onChange={(e) => setMemberQuery(e.target.value)}
                              className="zapp-input w-full h-9 pl-8 pr-3 rounded-xl text-xs"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Or paste Firebase UID"
                              value={manualUid}
                              onChange={(e) => setManualUid(e.target.value)}
                              className="zapp-input flex-1 h-9 px-3 rounded-xl text-xs font-mono"
                            />
                            <button
                              type="button"
                              disabled={busyKey === `mem_${room.id}` || !manualUid.trim()}
                              onClick={() => void handleAddMember(room, manualUid)}
                              className="zapp-btn-primary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          </div>
                        </div>

                        {searchingUsers ? (
                          <p className="text-[11px] text-[var(--zapp-muted)]">Searching users…</p>
                        ) : (
                          candidateUsers.filter((u) => !room.members.includes(u.uid)).length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {candidateUsers
                                .filter((u) => !room.members.includes(u.uid))
                                .slice(0, 8)
                                .map((u) => (
                                  <button
                                    key={u.uid}
                                    type="button"
                                    disabled={busyKey === `mem_${room.id}`}
                                    onClick={() => void handleAddMember(room, u.uid)}
                                    className="zapp-btn-secondary h-8 px-2.5 rounded-xl text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50"
                                  >
                                    <UserPlus className="w-3 h-3" />
                                    <span>{u.displayName || u.username}</span>
                                  </button>
                                ))}
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </GlassSurface>
      </div>
    </div>
  );
};
