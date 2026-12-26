import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  EyeOff,
  FlaskConical,
  Gamepad2,
  Globe,
  KeyRound,
  Link2,
  Lock,
  PlugZap,
  Power,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Star,
  Unplug,
  Users,
  XCircle,
} from 'lucide-react';
import {
  buildApiHmacSnippet,
  buildDeepLinkSnippet,
  buildSdkIntegrationSnippet,
  DEFAULT_API_CONFIG,
  DEFAULT_DEEP_LINK_CONFIG,
  DEFAULT_SDK_CONFIG,
  GAME_AUTH_METHODS,
  GAME_BRIDGE_EVENT_TYPES,
  GAME_CONNECTION_METHODS,
  GAME_INTEGRATION_TYPES,
  GAME_LAUNCH_MODES,
  GAME_PLATFORMS,
  getGamePublishMeta,
  ZAPP_GAME_BRIDGE_PROTOCOL,
  ZAPP_GAME_SDK_VERSION,
  type ConnectedGameRecord,
  type GameAuthMethod,
  type GameBridgeEventType,
  type GameConfigurationRecord,
  type GameConnectionLogRecord,
  type GameConnectionMethod,
  type GameConnectionStatus,
  type GameConnectorDashboardStats,
  type GameFormInput,
  type GameIntegrationType,
  type GameLaunchMode,
  type GamePlatform,
  type GamePublishPatchInput,
  type GameSessionRecord,
} from '../../core/gameConnectorPolicy';
import {
  createAdminTestGameSession,
  fetchGameConnectionLogsAdmin,
  fetchGameConnectorOverviewAdmin,
  publishConnectedGameAdmin,
  registerConnectedGameAdmin,
  revokeGameSessionAdmin,
  rotateGameApiSecretAdmin,
  testConnectedGameAdmin,
  updateConnectedGameAdmin,
  updateConnectedGameStatusAdmin,
} from '../../services/gameConnectorService';
import {
  UniversalGameBridge,
  type BridgeTelemetryEntry,
} from '../gameConnector/UniversalGameBridge';
import { GlassSurface, NeonPillButton, SegmentedPillTabs } from '../../components/ui';

type ConnectorSubTab = 'dashboard' | 'configure' | 'logs' | 'docs' | 'sandbox';

const STATUS_BADGE_STYLES: Record<GameConnectionStatus, string> = {
  connected: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  pending: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  error: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
  disconnected: 'bg-slate-500/15 text-slate-400 border-slate-500/35',
};

const INTEGRATION_LABELS: Record<GameIntegrationType, string> = {
  web: 'Web Game Connector (HTTPS)',
  sdk: 'Game SDK Connector (postMessage)',
  api: 'API Connector (Backend HMAC)',
  deep_link: 'Deep Link Connector (Native App)',
};

export const AdminGameConnectorPanel: React.FC<{
  onNotify?: (msg: string) => void;
}> = ({ onNotify }) => {
  const [subTab, setSubTab] = useState<ConnectorSubTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<GameConnectorDashboardStats>({
    totalConnected: 0,
    activeGames: 0,
    inactiveGames: 0,
    failedConnections: 0,
    pendingConnections: 0,
    recentSessionsCount: 0,
  });
  const [games, setGames] = useState<ConnectedGameRecord[]>([]);
  const [configs, setConfigs] = useState<Record<string, GameConfigurationRecord>>({});
  const [sessions, setSessions] = useState<GameSessionRecord[]>([]);
  const [logs, setLogs] = useState<GameConnectionLogRecord[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [oneTimeSecret, setOneTimeSecret] = useState<{ gameName: string; secret: string } | null>(null);
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});
  const [expandedPublishGameId, setExpandedPublishGameId] = useState<string | null>(null);

  // Add / Edit form state
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [gameUrl, setGameUrl] = useState('');
  const [integrationType, setIntegrationType] = useState<GameIntegrationType>('web');
  const [packageIdentifier, setPackageIdentifier] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [supportedPlatforms, setSupportedPlatforms] = useState<GamePlatform[]>(['web', 'android', 'ios']);
  const [connectionMethod, setConnectionMethod] = useState<GameConnectionMethod>('https_iframe');
  const [authMethod, setAuthMethod] = useState<GameAuthMethod>('signed_session_token');
  const [launchMode, setLaunchMode] = useState<GameLaunchMode>('iframe_sandbox');
  const [allowedOriginsText, setAllowedOriginsText] = useState('');
  const [sessionTtlMinutes, setSessionTtlMinutes] = useState('15');
  const [emitScoreEvents, setEmitScoreEvents] = useState(true);
  const [emitAchievementEvents, setEmitAchievementEvents] = useState(true);
  const [emitProgressEvents, setEmitProgressEvents] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [webhookCallbackUrl, setWebhookCallbackUrl] = useState('');
  const [syncIntervalSeconds, setSyncIntervalSeconds] = useState('60');
  const [maxScorePerEvent, setMaxScorePerEvent] = useState('100000');
  const [androidScheme, setAndroidScheme] = useState('');
  const [iosScheme, setIosScheme] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [fallbackMessage, setFallbackMessage] = useState('Install the external game app to continue.');

  // Logs filter & Docs selection
  const [logFilterGameId, setLogFilterGameId] = useState<string>('all');
  const [filteredLogs, setFilteredLogs] = useState<GameConnectionLogRecord[] | null>(null);
  const [selectedDocGameId, setSelectedDocGameId] = useState<string>('');

  // Live Bridge Test Sandbox state
  const [sandboxGameId, setSandboxGameId] = useState<string>('');
  const [sandboxSession, setSandboxSession] = useState<GameSessionRecord | null>(null);
  const [sandboxTelemetry, setSandboxTelemetry] = useState<BridgeTelemetryEntry[]>([]);
  const bridgeRef = useRef<UniversalGameBridge | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchGameConnectorOverviewAdmin();
      setStats(data.stats);
      setGames(data.games);
      setConfigs(data.configurations);
      setSessions(data.recentSessions);
      setLogs(data.recentLogs);
      if (data.games.length > 0) {
        setSelectedDocGameId((prev) => prev || data.games[0].id);
        setSandboxGameId((prev) => prev || data.games[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Universal Game Connector.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
    };
  }, [loadOverview]);

  const resetForm = useCallback(() => {
    setEditingGameId(null);
    setName('');
    setDescription('');
    setLogoUrl('');
    setCoverImageUrl('');
    setGameUrl('');
    setIntegrationType('web');
    setPackageIdentifier('');
    setVersion('1.0.0');
    setSupportedPlatforms(['web', 'android', 'ios']);
    setConnectionMethod('https_iframe');
    setAuthMethod('signed_session_token');
    setLaunchMode('iframe_sandbox');
    setAllowedOriginsText('');
    setSessionTtlMinutes(String(DEFAULT_SDK_CONFIG.sessionTtlMinutes));
    setEmitScoreEvents(true);
    setEmitAchievementEvents(true);
    setEmitProgressEvents(true);
    setApiBaseUrl('');
    setWebhookCallbackUrl('');
    setSyncIntervalSeconds(String(DEFAULT_API_CONFIG.syncIntervalSeconds));
    setMaxScorePerEvent(String(DEFAULT_API_CONFIG.maxScorePerEvent));
    setAndroidScheme('');
    setIosScheme('');
    setFallbackUrl('');
    setFallbackMessage(DEFAULT_DEEP_LINK_CONFIG.fallbackMessage);
  }, []);

  const populateFormForEdit = useCallback(
    (game: ConnectedGameRecord) => {
      const cfg = configs[game.id];
      setEditingGameId(game.id);
      setName(game.name);
      setDescription(game.description);
      setLogoUrl(game.logoUrl || '');
      setCoverImageUrl(game.coverImageUrl || '');
      setGameUrl(game.gameUrl);
      setIntegrationType(game.integrationType);
      setPackageIdentifier(game.packageIdentifier);
      setVersion(game.version);
      setSupportedPlatforms(game.supportedPlatforms);
      setConnectionMethod(game.connectionMethod);
      setAuthMethod(game.authMethod);
      setLaunchMode(game.launchMode);
      setAllowedOriginsText((cfg?.allowedOrigins || []).join('\n'));
      setSessionTtlMinutes(String(cfg?.sdkConfig.sessionTtlMinutes ?? 15));
      setEmitScoreEvents(cfg?.sdkConfig.emitScoreEvents ?? true);
      setEmitAchievementEvents(cfg?.sdkConfig.emitAchievementEvents ?? true);
      setEmitProgressEvents(cfg?.sdkConfig.emitProgressEvents ?? true);
      setApiBaseUrl(cfg?.apiConfig.apiBaseUrl || '');
      setWebhookCallbackUrl(cfg?.apiConfig.webhookCallbackUrl || '');
      setSyncIntervalSeconds(String(cfg?.apiConfig.syncIntervalSeconds ?? 60));
      setMaxScorePerEvent(String(cfg?.apiConfig.maxScorePerEvent ?? 100000));
      setAndroidScheme(cfg?.deepLinkConfig.androidScheme || '');
      setIosScheme(cfg?.deepLinkConfig.iosScheme || '');
      setFallbackUrl(cfg?.deepLinkConfig.fallbackUrl || '');
      setFallbackMessage(cfg?.deepLinkConfig.fallbackMessage || DEFAULT_DEEP_LINK_CONFIG.fallbackMessage);
      setSubTab('configure');
    },
    [configs],
  );

  const buildFormPayload = (): GameFormInput => ({
    name: name.trim(),
    description: description.trim(),
    logoUrl: logoUrl.trim(),
    coverImageUrl: coverImageUrl.trim(),
    gameUrl: gameUrl.trim(),
    integrationType,
    packageIdentifier: packageIdentifier.trim(),
    version: version.trim(),
    supportedPlatforms,
    connectionMethod,
    authMethod,
    launchMode,
    allowedOrigins: allowedOriginsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    sdkConfig: {
      sdkVersion: ZAPP_GAME_SDK_VERSION,
      sessionTtlMinutes: Number(sessionTtlMinutes) || 15,
      emitScoreEvents,
      emitAchievementEvents,
      emitProgressEvents,
    },
    apiConfig: {
      apiBaseUrl: apiBaseUrl.trim(),
      webhookCallbackUrl: webhookCallbackUrl.trim(),
      syncIntervalSeconds: Number(syncIntervalSeconds) || 60,
      maxScorePerEvent: Number(maxScorePerEvent) || 100000,
    },
    deepLinkConfig: {
      androidScheme: androidScheme.trim(),
      iosScheme: iosScheme.trim(),
      fallbackUrl: fallbackUrl.trim(),
      fallbackMessage: fallbackMessage.trim(),
    },
  });

  const handleSaveOrConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('save_form');
    try {
      const payload = buildFormPayload();
      if (editingGameId) {
        const res = await updateConnectedGameAdmin(editingGameId, payload);
        onNotify?.(`Configuration saved for ${res.game.name}.`);
      } else {
        const res = await registerConnectedGameAdmin(payload);
        setEditingGameId(res.game.id);
        setSelectedDocGameId(res.game.id);
        setSandboxGameId(res.game.id);
        if (res.oneTimeApiSecret) {
          setOneTimeSecret({ gameName: res.game.name, secret: res.oneTimeApiSecret });
        }
        onNotify?.(`Connected ${res.game.name} (status: pending — run Test Connection next).`);
      }
      await loadOverview();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not save game configuration.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestGame = async (gameId: string) => {
    setBusyKey(`test_${gameId}`);
    try {
      const res = await testConnectedGameAdmin(gameId);
      onNotify?.(
        res.diagnostic.compatible
          ? `Connection verified (${res.diagnostic.latencyMs}ms).`
          : `Test failed: ${res.diagnostic.message}`,
      );
      await loadOverview();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleGameStatus = async (gameId: string, action: 'activate' | 'deactivate' | 'disconnect') => {
    setBusyKey(`${action}_${gameId}`);
    try {
      const res = await updateConnectedGameStatusAdmin(gameId, action);
      onNotify?.(res.message);
      await loadOverview();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : `Could not ${action} game.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handlePublishUpdate = async (gameId: string, patch: GamePublishPatchInput, actionLabel: string) => {
    setBusyKey(`pub_${actionLabel}_${gameId}`);
    try {
      const res = await publishConnectedGameAdmin(gameId, patch);
      onNotify?.(res.message);
      await loadOverview();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Publishing update failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRotateSecret = async (game: ConnectedGameRecord) => {
    setBusyKey(`rotate_${game.id}`);
    try {
      const res = await rotateGameApiSecretAdmin(game.id);
      setOneTimeSecret({ gameName: game.name, secret: res.oneTimeApiSecret });
      onNotify?.(`Rotated API HMAC secret for ${game.name}. Copy it now — it will not be shown again.`);
      await loadOverview();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Secret rotation failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenLogsForGame = async (gameId: string) => {
    setLogFilterGameId(gameId);
    setSubTab('logs');
    setBusyKey(`logs_${gameId}`);
    try {
      const res = await fetchGameConnectionLogsAdmin(gameId);
      setFilteredLogs(res.logs);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to load logs.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleStartSandboxSession = async () => {
    if (!sandboxGameId) return;
    setBusyKey('sandbox_start');
    try {
      bridgeRef.current?.stop();
      const res = await createAdminTestGameSession(sandboxGameId);
      const allowed = res.allowedOrigins.length > 0 ? res.allowedOrigins : [res.session.origin];
      const bridge = new UniversalGameBridge({
        gameId: res.session.gameId,
        sessionId: res.session.id,
        sessionToken: res.sessionToken,
        expiresAtMs: res.session.expiresAtMs,
        allowedOrigins: allowed,
        onLog: (entry) => setSandboxTelemetry((prev) => [entry, ...prev].slice(0, 40)),
        onExpired: () => {
          setSandboxSession((prev) => (prev ? { ...prev, status: 'expired' } : null));
        },
      });
      bridge.start();
      bridgeRef.current = bridge;
      setSandboxSession(res.session);
      setSandboxTelemetry([
        {
          id: `init_${Date.now()}`,
          timestampMs: Date.now(),
          direction: 'server',
          eventType: 'TEST_SESSION_ISSUED',
          ok: true,
          message: `Signed session ${res.session.id} issued for origin ${res.session.origin}`,
        },
      ]);
      onNotify?.('Signed Admin test session initialized.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not start test session.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleFireSandboxEvent = async (type: GameBridgeEventType) => {
    const bridge = bridgeRef.current;
    if (!bridge || !sandboxSession) return;
    const samplePayloads: Record<GameBridgeEventType, Record<string, unknown>> = {
      GAME_LAUNCHED: { sdkVersion: ZAPP_GAME_SDK_VERSION },
      GAME_READY: { sdkVersion: ZAPP_GAME_SDK_VERSION },
      PLAYER_AUTHENTICATED: { playerAlias: 'AdminTester' },
      SCORE_UPDATED: { score: 420, level: 2 },
      LEVEL_COMPLETED: { level: 2, score: 650 },
      ACHIEVEMENT_UNLOCKED: { achievementCode: 'connector_verified', title: 'Bridge Verified' },
      GAME_PROGRESS_UPDATED: { progressPercent: 60, currentLevel: 3 },
      GAME_CLOSED: { reason: 'Admin test harness closed session' },
      SESSION_EXPIRED: { reason: 'Simulated expiry event' },
    };
    const envelope = bridge.buildEnvelope(type, samplePayloads[type]);
    await bridge.processValidatedMessage(sandboxSession.origin, envelope, {
      allowAdminSandboxOrigin: true,
    });
  };

  const handleTestNegativeSecurity = async (mode: 'bad_origin' | 'bad_schema') => {
    const bridge = bridgeRef.current;
    if (!bridge || !sandboxSession) return;
    if (mode === 'bad_origin') {
      const env = bridge.buildEnvelope('SCORE_UPDATED', { score: 99999 });
      await bridge.processValidatedMessage('https://evil-untrusted.example', env);
    } else {
      await bridge.processValidatedMessage(
        sandboxSession.origin,
        { protocol: 'wrong/v0', type: 'SCORE_UPDATED', payload: { score: -999999999 } },
        { allowAdminSandboxOrigin: true },
      );
    }
  };

  const handleRevokeSandboxSession = async () => {
    if (!sandboxSession) return;
    setBusyKey('sandbox_revoke');
    try {
      await revokeGameSessionAdmin(sandboxSession.id);
      bridgeRef.current?.notifyRevoked();
      setSandboxSession((prev) => (prev ? { ...prev, status: 'revoked' } : null));
      onNotify?.(`Session ${sandboxSession.id} revoked immediately.`);
      await loadOverview();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not revoke session.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.(`${label} copied to clipboard.`);
    } catch {
      onNotify?.(`Could not copy ${label}.`);
    }
  };

  const editingGame = useMemo(
    () => (editingGameId ? games.find((g) => g.id === editingGameId) || null : null),
    [editingGameId, games],
  );
  const docGame = useMemo(
    () => games.find((g) => g.id === selectedDocGameId) || games[0] || null,
    [games, selectedDocGameId],
  );
  const displayedLogs = logFilterGameId === 'all' ? logs : filteredLogs ?? logs.filter((l) => l.gameId === logFilterGameId);

  const togglePlatform = (platform: GamePlatform) => {
    setSupportedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform],
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Strict Admin Isolation Notice */}
      <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
              <PlugZap className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">Universal Game Connector</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Super Admin Only
                </span>
              </div>
              <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                Connect, validate, test, publish, and govern external games via Web, SDK, API HMAC, or Deep Link.
                Newly connected games stay in DRAFT until explicitly published to Zapp Rooms → Connected Games.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NeonPillButton
              size="sm"
              variant="secondary"
              leadingIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
              onClick={() => void loadOverview()}
            >
              Refresh
            </NeonPillButton>
            <NeonPillButton
              size="sm"
              variant="primary"
              leadingIcon={<Gamepad2 className="w-3.5 h-3.5" />}
              onClick={() => {
                resetForm();
                setSubTab('configure');
              }}
            >
              Connect Game
            </NeonPillButton>
          </div>
        </div>

        <div className="overflow-x-auto zapp-no-scrollbar">
          <SegmentedPillTabs
            ariaLabel="Universal Game Connector sections"
            size="sm"
            items={[
              { id: 'dashboard' as ConnectorSubTab, label: 'Dashboard', icon: <Activity className="w-3.5 h-3.5" /> },
              { id: 'configure' as ConnectorSubTab, label: editingGameId ? 'Edit Config' : 'Add Game', icon: <Link2 className="w-3.5 h-3.5" /> },
              { id: 'logs' as ConnectorSubTab, label: 'Connection Logs', icon: <ScrollText className="w-3.5 h-3.5" /> },
              { id: 'docs' as ConnectorSubTab, label: 'SDK & Docs', icon: <Code2 className="w-3.5 h-3.5" /> },
              { id: 'sandbox' as ConnectorSubTab, label: 'Bridge Test Sandbox', icon: <FlaskConical className="w-3.5 h-3.5" /> },
            ]}
            value={subTab}
            onChange={(next) => setSubTab(next)}
          />
        </div>
      </GlassSurface>

      {/* One-time API secret reveal banner (never stored in localStorage) */}
      {oneTimeSecret && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
              <KeyRound className="w-4 h-4 shrink-0" />
              One-Time API Secret for {oneTimeSecret.gameName}
            </div>
            <button
              type="button"
              onClick={() => setOneTimeSecret(null)}
              className="text-xs text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]"
            >
              Dismiss
            </button>
          </div>
          <p className="text-[11px] text-[var(--zapp-muted)]">
            Copy this secret into your external game backend immediately. Only a salted hash is persisted in Firestore; it cannot be viewed again.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono break-all select-all">
              {oneTimeSecret.secret}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy(oneTimeSecret.secret, 'API Secret')}
              className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs inline-flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SUBTAB 1: DASHBOARD */}
      {subTab === 'dashboard' && (
        <div className="space-y-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Total Connected', value: stats.totalConnected, color: 'text-cyan-400' },
              { label: 'Active Games', value: stats.activeGames, color: 'text-emerald-400' },
              { label: 'Inactive Games', value: stats.inactiveGames, color: 'text-slate-300' },
              { label: 'Failed Connections', value: stats.failedConnections, color: 'text-rose-400' },
              { label: 'Recent Sessions', value: stats.recentSessionsCount, color: 'text-sky-400' },
            ].map((kpi) => (
              <GlassSurface key={kpi.label} variant="base" radius="2xl" padding="sm" className="space-y-1">
                <p className="text-[11px] text-[var(--zapp-muted)]">{kpi.label}</p>
                <p className={`text-2xl font-bold font-display ${kpi.color}`}>{kpi.value}</p>
              </GlassSurface>
            ))}
          </div>

          {/* Connected Games List */}
          <GlassSurface variant="base" radius="3xl" padding="none" className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--zapp-border)] flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Registered External Games ({games.length})</h3>
              <span className="text-[11px] text-[var(--zapp-muted)]">
                Only explicitly PUBLISHED &amp; ENABLED games appear in Zapp Rooms
              </span>
            </div>

            {loading ? (
              <p className="p-8 text-center text-xs text-[var(--zapp-muted)]">Loading connector registry…</p>
            ) : games.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <Gamepad2 className="w-8 h-8 mx-auto text-[var(--zapp-muted)] opacity-60" />
                <p className="text-sm font-medium">No external games connected yet</p>
                <p className="text-xs text-[var(--zapp-muted)] max-w-md mx-auto">
                  Use Connect Game to register a compatible HTTPS Web Game, SDK game, backend API game, or native Deep Link game.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]">
                {games.map((game) => {
                  const cfg = configs[game.id];
                  const pub = getGamePublishMeta(game);
                  const isPubExpanded = expandedPublishGameId === game.id;
                  const schedVal =
                    scheduleInputs[game.id] ??
                    (pub.scheduledPublishAtMs > 0
                      ? new Date(pub.scheduledPublishAtMs - new Date().getTimezoneOffset() * 60000)
                          .toISOString()
                          .slice(0, 16)
                      : '');
                  const pubBadgeStyle =
                    pub.publishState === 'published' && pub.enabled
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : pub.publishState === 'scheduled'
                        ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                        : pub.publishState === 'unpublished'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                          : 'bg-slate-500/15 text-slate-300 border-slate-500/35';
                  return (
                    <div key={game.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0 overflow-hidden">
                            {game.logoUrl ? (
                              <img src={game.logoUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Gamepad2 className="w-5 h-5 text-cyan-400" />
                            )}
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold truncate">{game.name}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${STATUS_BADGE_STYLES[game.status]}`}>
                                {game.status}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border inline-flex items-center gap-1 ${pubBadgeStyle}`}>
                                {pub.publishState === 'published' ? <Globe className="w-2.5 h-2.5" /> : pub.publishState === 'scheduled' ? <Calendar className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
                                {pub.publishState}
                              </span>
                              {!pub.enabled && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/35">
                                  DISABLED
                                </span>
                              )}
                              {pub.featured && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/35 inline-flex items-center gap-1">
                                  <Star className="w-2.5 h-2.5" /> Featured
                                </span>
                              )}
                              {pub.multiplayerSupported && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-indigo-500/15 text-indigo-300 border border-indigo-500/35 inline-flex items-center gap-1">
                                  <Users className="w-2.5 h-2.5" /> MP · {pub.maxPlayers}p
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-[var(--zapp-border)] text-[var(--zapp-muted)] uppercase">
                                {game.integrationType}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--zapp-muted)] line-clamp-1">{game.description}</p>
                            <p className="text-[11px] font-mono text-[var(--zapp-muted)] truncate">
                              {game.packageIdentifier} · v{game.version} · {game.gameUrl}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyKey === `test_${game.id}`}
                            onClick={() => void handleTestGame(game.id)}
                            className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold disabled:opacity-50"
                          >
                            {busyKey === `test_${game.id}` ? 'Testing…' : 'Test Connection'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedPublishGameId(isPubExpanded ? null : game.id)}
                            className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 ${
                              pub.publishState === 'published' && pub.enabled
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'zapp-btn-primary'
                            }`}
                          >
                            <Globe className="w-3 h-3" /> Publishing
                          </button>
                          <button
                            type="button"
                            onClick={() => populateFormForEdit(game)}
                            className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px]"
                          >
                            Edit
                          </button>
                          {game.active ? (
                            <button
                              type="button"
                              disabled={busyKey === `deactivate_${game.id}`}
                              onClick={() => void handleGameStatus(game.id, 'deactivate')}
                              className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1 text-amber-300"
                            >
                              <Power className="w-3 h-3" /> Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyKey === `activate_${game.id}` || game.status !== 'connected'}
                              title={game.status !== 'connected' ? 'Run Test Connection first' : 'Activate Game'}
                              onClick={() => void handleGameStatus(game.id, 'activate')}
                              className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                            >
                              <Power className="w-3 h-3" /> Activate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleOpenLogsForGame(game.id)}
                            className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px]"
                          >
                            Logs
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDocGameId(game.id);
                              setSubTab('docs');
                            }}
                            className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px]"
                          >
                            Integration
                          </button>
                          {(game.authMethod === 'api_hmac' || game.integrationType === 'api') && (
                            <button
                              type="button"
                              disabled={busyKey === `rotate_${game.id}`}
                              onClick={() => void handleRotateSecret(game)}
                              className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1"
                            >
                              <KeyRound className="w-3 h-3" /> Rotate Key
                            </button>
                          )}
                          {game.status !== 'disconnected' && (
                            <button
                              type="button"
                              disabled={busyKey === `disconnect_${game.id}`}
                              onClick={() => void handleGameStatus(game.id, 'disconnect')}
                              className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] text-rose-400 inline-flex items-center gap-1"
                            >
                              <Unplug className="w-3 h-3" /> Disconnect
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Publishing & Rooms Availability Controls */}
                      {isPubExpanded && (
                        <div className="rounded-2xl p-3.5 bg-[var(--zapp-surface)] border border-cyan-500/25 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold flex items-center gap-1.5">
                              <Globe className="w-3.5 h-3.5 text-cyan-400" />
                              Publishing &amp; Zapp Rooms Controls
                            </span>
                            <span className="text-[10px] text-[var(--zapp-muted)]">
                              Changes sync in real time to all Zapp Rooms users
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={game.status !== 'connected' || Boolean(busyKey)}
                              title={game.status !== 'connected' ? 'Run Test Connection first' : 'Publish live to Zapp Rooms'}
                              onClick={() => void handlePublishUpdate(game.id, { publishState: 'published', enabled: true }, 'publish')}
                              className="zapp-btn-primary h-8 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                            >
                              <Globe className="w-3 h-3" /> Publish Now
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => void handlePublishUpdate(game.id, { publishState: 'unpublished' }, 'unpublish')}
                              className="zapp-btn-secondary h-8 px-3 rounded-lg text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1.5 disabled:opacity-40"
                            >
                              <EyeOff className="w-3 h-3" /> Unpublish
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => void handlePublishUpdate(game.id, { publishState: 'draft' }, 'draft')}
                              className="zapp-btn-secondary h-8 px-3 rounded-lg text-[11px] disabled:opacity-40"
                            >
                              Save as Draft
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => void handlePublishUpdate(game.id, { enabled: !pub.enabled }, 'enabled')}
                              className={`h-8 px-3 rounded-lg text-[11px] font-semibold border disabled:opacity-40 ${
                                pub.enabled
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                  : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                              }`}
                            >
                              {pub.enabled ? 'Enabled' : 'Disabled'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => void handlePublishUpdate(game.id, { featured: !pub.featured }, 'featured')}
                              className={`h-8 px-3 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 disabled:opacity-40 ${
                                pub.featured
                                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                                  : 'border-[var(--zapp-border)] text-[var(--zapp-muted)]'
                              }`}
                            >
                              <Star className="w-3 h-3" /> {pub.featured ? 'Featured' : 'Set Featured'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() =>
                                void handlePublishUpdate(
                                  game.id,
                                  { multiplayerSupported: !pub.multiplayerSupported },
                                  'mp',
                                )
                              }
                              className={`h-8 px-3 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 disabled:opacity-40 ${
                                pub.multiplayerSupported
                                  ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                                  : 'border-[var(--zapp-border)] text-[var(--zapp-muted)]'
                              }`}
                            >
                              <Users className="w-3 h-3" /> {pub.multiplayerSupported ? 'Multiplayer ON' : 'Multiplayer OFF'}
                            </button>
                            {pub.multiplayerSupported && (
                              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--zapp-muted)] ml-1">
                                Max Players:
                                <select
                                  value={pub.maxPlayers}
                                  onChange={(e) =>
                                    void handlePublishUpdate(
                                      game.id,
                                      { maxPlayers: Number(e.target.value) },
                                      'maxp',
                                    )
                                  }
                                  className="h-8 px-2 rounded-lg bg-[var(--zapp-card)] border border-[var(--zapp-border)] text-[var(--zapp-text)] text-[11px]"
                                >
                                  {[2, 3, 4, 6, 8, 12, 16].map((n) => (
                                    <option key={n} value={n}>{n}</option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--zapp-border)]">
                            <Calendar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span className="text-[11px] text-[var(--zapp-muted)]">Schedule (optional):</span>
                            <input
                              type="datetime-local"
                              value={schedVal}
                              onChange={(e) =>
                                setScheduleInputs((prev) => ({ ...prev, [game.id]: e.target.value }))
                              }
                              className="h-8 px-2 rounded-lg bg-[var(--zapp-card)] border border-[var(--zapp-border)] text-[11px] text-[var(--zapp-text)]"
                            />
                            <button
                              type="button"
                              disabled={!schedVal || game.status !== 'connected' || Boolean(busyKey)}
                              onClick={() => {
                                const ts = new Date(schedVal).getTime();
                                if (!Number.isFinite(ts) || ts <= Date.now()) {
                                  onNotify?.('Pick a future date and time to schedule publishing.');
                                  return;
                                }
                                void handlePublishUpdate(
                                  game.id,
                                  { publishState: 'scheduled', scheduledPublishAtMs: ts },
                                  'schedule',
                                );
                              }}
                              className="zapp-btn-secondary h-8 px-3 rounded-lg text-[11px] font-semibold text-sky-300 disabled:opacity-40"
                            >
                              Schedule Publish
                            </button>
                            {pub.publishState === 'scheduled' && pub.scheduledPublishAtMs > 0 && (
                              <span className="text-[10px] text-sky-300">
                                Scheduled for {new Date(pub.scheduledPublishAtMs).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {game.lastDiagnosticMessage && (
                        <div className="rounded-xl px-3 py-2 bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-[11px] flex flex-wrap items-center justify-between gap-2">
                          <span className={game.status === 'error' ? 'text-rose-300' : 'text-[var(--zapp-muted)]'}>
                            {game.status === 'error' ? 'Diagnostic Error: ' : 'Status: '}
                            {game.lastDiagnosticMessage}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--zapp-muted)]">
                            {cfg?.apiConfig.hasApiSecret ? `Key: ${cfg.apiConfig.apiKeyPrefix}… · ` : ''}
                            {game.lastTestedAtMs ? `Tested ${new Date(game.lastTestedAtMs).toLocaleString()}` : 'Not tested yet'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </GlassSurface>

          {/* Recent Sessions */}
          <GlassSurface variant="base" radius="3xl" padding="none" className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--zapp-border)]">
              <h3 className="text-sm font-semibold">Recent Game Sessions ({sessions.length})</h3>
            </div>
            {sessions.length === 0 ? (
              <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
                No game sessions recorded yet. Launch a session in the Bridge Test Sandbox tab to verify token signing and events.
              </p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)] max-h-72 overflow-y-auto">
                {sessions.map((s) => (
                  <div key={s.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {s.gameName}{' '}
                        {s.isAdminTest && (
                          <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                            ADMIN TEST
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--zapp-muted)] truncate">
                        {s.id} · status={s.status} · events={s.eventCount} · score={s.lastScore} · last={s.lastEventType}
                      </p>
                    </div>
                    {s.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => void revokeGameSessionAdmin(s.id).then(() => loadOverview())}
                        className="text-xs text-rose-400 font-semibold"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </GlassSurface>
        </div>
      )}

      {/* SUBTAB 2: ADD / EDIT CONFIGURATION */}
      {subTab === 'configure' && (
        <form onSubmit={(e) => void handleSaveOrConnect(e)} className="space-y-5">
          <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">
                  {editingGameId ? `Configure: ${editingGame?.name || editingGameId}` : 'Connect External Game'}
                </h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  HTTPS-only for Web/SDK/API connectors. Internal/localhost/metadata hosts are blocked automatically.
                </p>
              </div>
              {editingGameId && (
                <button type="button" onClick={resetForm} className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs">
                  New Game
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Name *</label>
                <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cyber Drift Arena" className="zapp-input w-full h-10 px-3 rounded-xl text-xs" />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Package / Identifier *</label>
                <input required maxLength={128} value={packageIdentifier} onChange={(e) => setPackageIdentifier(e.target.value)} placeholder="e.g. com.studio.cyberdrift" className="zapp-input w-full h-10 px-3 rounded-xl text-xs font-mono" />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Description *</label>
                <textarea required rows={2} maxLength={400} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short summary of the external game and integration purpose." className="zapp-input w-full p-3 rounded-xl text-xs resize-none" />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game URL / Deep Link URI *</label>
                <input required maxLength={500} value={gameUrl} onChange={(e) => setGameUrl(e.target.value)} placeholder={integrationType === 'deep_link' ? 'mygame://launch?source=zapp' : 'https://games.example.com/play'} className="zapp-input w-full h-10 px-3 rounded-xl text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Version *</label>
                <input required maxLength={32} value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" className="zapp-input w-full h-10 px-3 rounded-xl text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Logo / Icon URL (HTTPS)</label>
                <input maxLength={500} value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://cdn.example.com/logo.png" className="zapp-input w-full h-10 px-3 rounded-xl text-xs" />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Cover Image URL (HTTPS)</label>
                <input maxLength={500} value={coverImageUrl} onChange={(e) => setCoverImageUrl(e.target.value)} placeholder="https://cdn.example.com/cover.jpg" className="zapp-input w-full h-10 px-3 rounded-xl text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Integration Type</label>
                <select value={integrationType} onChange={(e) => setIntegrationType(e.target.value as GameIntegrationType)} className="zapp-input w-full h-10 px-2.5 rounded-xl text-xs">
                  {GAME_INTEGRATION_TYPES.map((t) => <option key={t} value={t}>{INTEGRATION_LABELS[t]}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Connection Method</label>
                <select value={connectionMethod} onChange={(e) => setConnectionMethod(e.target.value as GameConnectionMethod)} className="zapp-input w-full h-10 px-2.5 rounded-xl text-xs">
                  {GAME_CONNECTION_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Authentication Method</label>
                <select value={authMethod} onChange={(e) => setAuthMethod(e.target.value as GameAuthMethod)} className="zapp-input w-full h-10 px-2.5 rounded-xl text-xs">
                  {GAME_AUTH_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Game Launch Mode</label>
                <select value={launchMode} onChange={(e) => setLaunchMode(e.target.value as GameLaunchMode)} className="zapp-input w-full h-10 px-2.5 rounded-xl text-xs">
                  {GAME_LAUNCH_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-[var(--zapp-muted)]">Supported Platforms</label>
              <div className="flex flex-wrap gap-2">
                {GAME_PLATFORMS.map((plat) => {
                  const selected = supportedPlatforms.includes(plat);
                  return (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => togglePlatform(plat)}
                      className={`h-8 px-3 rounded-full text-xs font-medium border uppercase ${
                        selected ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300' : 'border-[var(--zapp-border)] text-[var(--zapp-muted)]'
                      }`}
                    >
                      {plat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--zapp-muted)]">Allowed Bridge Origins (one HTTPS origin per line)</label>
              <textarea rows={2} value={allowedOriginsText} onChange={(e) => setAllowedOriginsText(e.target.value)} placeholder="https://games.example.com" className="zapp-input w-full p-3 rounded-xl text-xs font-mono resize-none" />
            </div>

            {/* Optional SDK Configuration */}
            <div className="p-4 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] space-y-3">
              <p className="text-xs font-semibold">Optional SDK Configuration</p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--zapp-muted)]">Session TTL (5–60 min)</label>
                  <input type="number" min={5} max={60} value={sessionTtlMinutes} onChange={(e) => setSessionTtlMinutes(e.target.value)} className="zapp-input w-full h-9 px-2.5 rounded-lg text-xs" />
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={emitScoreEvents} onChange={(e) => setEmitScoreEvents(e.target.checked)} /> Emit Score Events
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={emitAchievementEvents} onChange={(e) => setEmitAchievementEvents(e.target.checked)} /> Emit Achievements
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={emitProgressEvents} onChange={(e) => setEmitProgressEvents(e.target.checked)} /> Emit Progress
                </label>
              </div>
            </div>

            {/* Optional API Configuration */}
            <div className="p-4 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] space-y-3">
              <p className="text-xs font-semibold">Optional API Connector Configuration</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input value={apiBaseUrl} onChange={(e) => setApiBaseUrl(e.target.value)} placeholder="API Base URL (https://api.example.com)" className="zapp-input h-9 px-3 rounded-lg text-xs font-mono" />
                <input value={webhookCallbackUrl} onChange={(e) => setWebhookCallbackUrl(e.target.value)} placeholder="Webhook Callback URL (https://...)" className="zapp-input h-9 px-3 rounded-lg text-xs font-mono" />
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--zapp-muted)]">Sync Interval (seconds)</label>
                  <input type="number" min={10} max={3600} value={syncIntervalSeconds} onChange={(e) => setSyncIntervalSeconds(e.target.value)} className="zapp-input w-full h-9 px-2.5 rounded-lg text-xs" />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--zapp-muted)]">Max Score Per Event Bound</label>
                  <input type="number" min={1} max={10000000} value={maxScorePerEvent} onChange={(e) => setMaxScorePerEvent(e.target.value)} className="zapp-input w-full h-9 px-2.5 rounded-lg text-xs" />
                </div>
              </div>
            </div>

            {/* Optional Deep Link Configuration */}
            {integrationType === 'deep_link' && (
              <div className="p-4 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] space-y-3">
                <p className="text-xs font-semibold">Deep Link &amp; Unavailable-App Fallback</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input value={androidScheme} onChange={(e) => setAndroidScheme(e.target.value)} placeholder="Android Scheme (mygame://launch)" className="zapp-input h-9 px-3 rounded-lg text-xs font-mono" />
                  <input value={iosScheme} onChange={(e) => setIosScheme(e.target.value)} placeholder="iOS Scheme (mygame://launch)" className="zapp-input h-9 px-3 rounded-lg text-xs font-mono" />
                  <input value={fallbackUrl} onChange={(e) => setFallbackUrl(e.target.value)} placeholder="Fallback Store / Web URL (https://...)" className="zapp-input h-9 px-3 rounded-lg text-xs" />
                  <input value={fallbackMessage} onChange={(e) => setFallbackMessage(e.target.value)} placeholder="Fallback Message" className="zapp-input h-9 px-3 rounded-lg text-xs" />
                </div>
              </div>
            )}

            {/* Required Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <NeonPillButton type="submit" size="sm" variant="primary" disabled={busyKey === 'save_form'}>
                {editingGameId ? 'SAVE CONFIGURATION' : 'CONNECT GAME'}
              </NeonPillButton>
              {editingGameId && (
                <>
                  <NeonPillButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyKey === `test_${editingGameId}`}
                    onClick={() => void handleTestGame(editingGameId)}
                  >
                    TEST CONNECTION
                  </NeonPillButton>
                  <NeonPillButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={editingGame?.status !== 'connected' || busyKey === `activate_${editingGameId}`}
                    onClick={() => void handleGameStatus(editingGameId, 'activate')}
                  >
                    ACTIVATE GAME
                  </NeonPillButton>
                  <NeonPillButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyKey === `disconnect_${editingGameId}`}
                    onClick={() => void handleGameStatus(editingGameId, 'disconnect')}
                  >
                    DISCONNECT GAME
                  </NeonPillButton>
                </>
              )}
            </div>
          </GlassSurface>
        </form>
      )}

      {/* SUBTAB 3: CONNECTION LOGS */}
      {subTab === 'logs' && (
        <GlassSurface variant="base" radius="3xl" padding="none" className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Connection &amp; Bridge Diagnostic Logs ({displayedLogs.length})</h3>
            <select
              value={logFilterGameId}
              onChange={(e) => {
                const next = e.target.value;
                setLogFilterGameId(next);
                if (next === 'all') setFilteredLogs(null);
                else void fetchGameConnectionLogsAdmin(next).then((r) => setFilteredLogs(r.logs));
              }}
              className="zapp-input h-8 px-2.5 rounded-lg text-xs"
            >
              <option value="all">All Connected Games</option>
              {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="divide-y divide-[var(--zapp-border)] max-h-[28rem] overflow-y-auto">
            {displayedLogs.length === 0 ? (
              <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">No connection logs recorded yet.</p>
            ) : (
              displayedLogs.map((log) => (
                <div key={log.id} className="px-5 py-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {log.level === 'error' ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : log.level === 'warn' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                      <span className="font-semibold">{log.eventType}</span>
                      <span className="text-[var(--zapp-muted)]">· {log.gameName}</span>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--zapp-muted)]">
                      {log.httpStatus ? `HTTP ${log.httpStatus} · ` : ''}
                      {log.latencyMs ? `${log.latencyMs}ms · ` : ''}
                      {new Date(log.createdAtMs).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[var(--zapp-muted)]">{log.diagnosticMessage}</p>
                  {log.details && <p className="font-mono text-[10px] text-[var(--zapp-muted)] break-all">{log.details}</p>}
                </div>
              ))
            )}
          </div>
        </GlassSurface>
      )}

      {/* SUBTAB 4: SDK & API DOCUMENTATION */}
      {subTab === 'docs' && (
        <div className="space-y-4">
          <GlassSurface variant="base" radius="3xl" padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Zapp Game SDK &amp; API Integration Contract</h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Protocol: <code className="font-mono">{ZAPP_GAME_BRIDGE_PROTOCOL}</code> · SDK v{ZAPP_GAME_SDK_VERSION}
                </p>
              </div>
              {games.length > 0 && (
                <select value={selectedDocGameId} onChange={(e) => setSelectedDocGameId(e.target.value)} className="zapp-input h-8 px-2.5 rounded-lg text-xs">
                  {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GAME_BRIDGE_EVENT_TYPES.map((ev) => (
                <span key={ev} className="px-2 py-0.5 rounded-md bg-[var(--zapp-surface)] border border-[var(--zapp-border)] font-mono text-[10px]">
                  {ev}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-[var(--zapp-muted)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              All events verify origin allowlist, signed session token, replay nonce, and numeric bounds server-side. Client events never award Zapp wallet points automatically.
            </p>
          </GlassSurface>

          <GlassSurface variant="base" radius="3xl" padding="md" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold">1. Web / SDK Connector Snippet (postMessage Bridge)</h4>
              <button
                type="button"
                onClick={() => void handleCopy(buildSdkIntegrationSnippet(docGame?.id || 'game_example', window.location.origin), 'SDK snippet')}
                className="zapp-btn-secondary h-7 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-black/45 border border-white/10 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {buildSdkIntegrationSnippet(docGame?.id || 'game_example', window.location.origin)}
            </pre>
          </GlassSurface>

          <GlassSurface variant="base" radius="3xl" padding="md" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold">2. Backend API Connector HMAC-SHA256 Signing</h4>
              <button
                type="button"
                onClick={() => void handleCopy(buildApiHmacSnippet(docGame?.id || 'game_example'), 'API HMAC snippet')}
                className="zapp-btn-secondary h-7 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-black/45 border border-white/10 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {buildApiHmacSnippet(docGame?.id || 'game_example')}
            </pre>
          </GlassSurface>

          <GlassSurface variant="base" radius="3xl" padding="md" className="space-y-2.5">
            <h4 className="text-xs font-semibold inline-flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5 text-cyan-400" /> 3. Deep Link Configuration
            </h4>
            <pre className="p-3.5 rounded-xl bg-black/45 border border-white/10 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {buildDeepLinkSnippet(
                docGame || { name: 'External Native Game', packageIdentifier: 'com.example.game' },
                configs[docGame?.id || '']?.deepLinkConfig || DEFAULT_DEEP_LINK_CONFIG,
              )}
            </pre>
          </GlassSurface>
        </div>
      )}

      {/* SUBTAB 5: LIVE ADMIN BRIDGE TEST SANDBOX */}
      {subTab === 'sandbox' && (
        <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">Admin Bridge Test Environment</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Test Harness (Not a Public Game)
              </span>
            </div>
            <p className="text-xs text-[var(--zapp-muted)]">
              Issue a real short-lived HMAC-signed session token, exercise all 9 validated bridge events against the live server, verify unauthorized-origin and invalid-schema rejection, and test immediate session revocation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={sandboxGameId}
              onChange={(e) => setSandboxGameId(e.target.value)}
              className="zapp-input h-9 px-3 rounded-xl text-xs min-w-[220px]"
            >
              <option value="">Select registered game…</option>
              {games.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.status})</option>)}
            </select>
            <NeonPillButton
              size="sm"
              variant="primary"
              disabled={!sandboxGameId || busyKey === 'sandbox_start'}
              onClick={() => void handleStartSandboxSession()}
            >
              Issue Signed Test Session
            </NeonPillButton>
            {sandboxSession?.status === 'active' && (
              <NeonPillButton
                size="sm"
                variant="secondary"
                disabled={busyKey === 'sandbox_revoke'}
                onClick={() => void handleRevokeSandboxSession()}
              >
                Revoke Session Now
              </NeonPillButton>
            )}
          </div>

          {sandboxSession && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-[11px] font-mono">
                session={sandboxSession.id} · status={sandboxSession.status} · origin={sandboxSession.origin} · expires=
                {new Date(sandboxSession.expiresAtMs).toLocaleTimeString()}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {GAME_BRIDGE_EVENT_TYPES.map((ev) => (
                  <button
                    key={ev}
                    type="button"
                    onClick={() => void handleFireSandboxEvent(ev)}
                    className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[10px] font-mono"
                  >
                    Emit {ev}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleTestNegativeSecurity('bad_origin')}
                  className="h-8 px-2.5 rounded-lg text-[10px] font-semibold border border-rose-500/40 bg-rose-500/10 text-rose-300"
                >
                  Test Bad Origin Reject
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestNegativeSecurity('bad_schema')}
                  className="h-8 px-2.5 rounded-lg text-[10px] font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-300"
                >
                  Test Bad Schema Reject
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--zapp-border)] bg-black/35 max-h-72 overflow-y-auto divide-y divide-white/5">
            {sandboxTelemetry.length === 0 ? (
              <p className="p-5 text-xs text-[var(--zapp-muted)] text-center">
                No test harness events yet. Select a registered game and issue a signed test session.
              </p>
            ) : (
              sandboxTelemetry.map((entry) => (
                <div key={entry.id} className="px-4 py-2.5 text-[11px] flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <span className={`font-mono font-semibold ${entry.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                      [{entry.direction.toUpperCase()}] {entry.eventType}
                    </span>
                    <p className="text-[var(--zapp-muted)] break-all">{entry.message}</p>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--zapp-muted)] shrink-0">
                    {new Date(entry.timestampMs).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </GlassSurface>
      )}
    </div>
  );
};
