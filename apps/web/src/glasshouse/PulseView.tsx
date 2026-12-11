import { useAtomValue } from "@effect/atom-react";
import { worstHostPressureLevel, type DeviceSummary, type HostPressure } from "@t3tools/contracts";
import {
  formatCount,
  formatPercent,
  formatTokens,
  formatUsd,
  makeWindow,
} from "@t3tools/shared/usageFormat";
import { isModelCostUnknown } from "@t3tools/shared/usageMerge";
import {
  ActivityIcon,
  ArrowUpRightIcon,
  BarChart3Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  CpuIcon,
  HardDriveIcon,
  Loader2Icon,
  MonitorIcon,
  PowerOffIcon,
  RefreshCwIcon,
  ServerIcon,
  SettingsIcon,
  SmartphoneIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";

import { PROVIDER_PRESENTATION } from "../components/usage/usageProviders";
import { cn } from "../lib/utils";
import { deviceEnvironment, useDeviceState } from "../state/device";
import { useEnvironments, type EnvironmentPresentation } from "../state/environments";
import { environmentHostPressureAtom } from "../state/presentation";
import { useAtomCommand } from "../state/use-atom-command";
import { useUsage } from "../state/usage";
import { useGlasshouseActions } from "./actions";
import { formatRelativeTime, type GlasshouseWorkspaceModel } from "./model";
import { type GlasshousePulseTab, useGlasshouseStore } from "./store";

interface PulseViewProps {
  readonly model: GlasshouseWorkspaceModel;
  readonly activeTab: GlasshousePulseTab;
}

const PULSE_TABS: ReadonlyArray<{
  readonly id: GlasshousePulseTab;
  readonly label: string;
}> = [
  { id: "machines", label: "Machines" },
  { id: "devices", label: "Devices" },
  { id: "usage", label: "Usage" },
];

export function PulseView({ model, activeTab }: PulseViewProps) {
  const setPulseTab = useGlasshouseStore((s) => s.setPulseTab);

  return (
    <div className="gh-scroll h-full overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-[1060px] space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-[var(--gh-ink)]">Pulse</h1>
            <p className="mt-1 text-[13px] text-[var(--gh-ink-muted)]">
              Live machines, simulators & devices, and model usage across your T3 environments.
            </p>
          </div>

          {/* Segmented tabs */}
          <div className="inline-flex items-center rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] p-1">
            {PULSE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPulseTab(tab.id)}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-[var(--gh-ink)] text-[var(--gh-canvas)]"
                    : "text-[var(--gh-ink-secondary)] hover:text-[var(--gh-ink)]",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {activeTab === "machines" && <PulseMachinesPanel model={model} />}
        {activeTab === "devices" && <PulseDevicesPanel />}
        {activeTab === "usage" && <PulseUsagePanel />}
      </div>
    </div>
  );
}

function formatFreeBytes(bytes: number | null): string {
  if (bytes === null) return "—";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB free`;
  const mb = bytes / (1024 * 1024);
  return `${Math.round(mb)} MB free`;
}

function pressureBadge(pressure: HostPressure | undefined): {
  readonly label: string;
  readonly tone: string;
} {
  if (!pressure) {
    return {
      label: "Healthy",
      tone: "bg-[var(--gh-green-soft)] text-[var(--gh-green)]",
    };
  }
  const worst = worstHostPressureLevel(pressure);
  if (worst === "severe") {
    return {
      label: "Under load",
      tone: "bg-[var(--gh-red-soft)] text-[var(--gh-red)]",
    };
  }
  if (worst === "elevated") {
    return {
      label: "Busy",
      tone: "bg-[var(--gh-amber-soft)] text-[var(--gh-amber)]",
    };
  }
  return {
    label: "Calm",
    tone: "bg-[var(--gh-green-soft)] text-[var(--gh-green)]",
  };
}

function PulseMachinesPanel({ model }: { readonly model: GlasshouseWorkspaceModel }) {
  const actions = useGlasshouseActions();
  const navigate = useNavigate();
  const { environments } = useEnvironments();
  const hostPressures = useAtomValue(environmentHostPressureAtom);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-[var(--gh-ink-muted)]">
          {environments.length} configured {environments.length === 1 ? "machine" : "machines"} ·{" "}
          {model.totalActiveRuns} active {model.totalActiveRuns === 1 ? "run" : "runs"}
        </div>
        <button
          type="button"
          onClick={() => void navigate({ to: "/settings/connections" })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
        >
          <SettingsIcon className="h-3.5 w-3.5" />
          <span>Manage connections</span>
        </button>
      </div>

      <div className="gh-card divide-y divide-[var(--gh-border)] overflow-hidden rounded-2xl">
        {environments.map((env) => {
          const connected = env.connection.phase === "connected";
          const pressure = hostPressures.get(env.environmentId);
          const badge = pressureBadge(pressure);
          const envSpaces = model.spaces.filter((s) => s.environmentId === env.environmentId);
          const runningCount = envSpaces.reduce((acc, s) => acc + s.runningCount, 0);
          const isOpen = expandedIds.has(env.environmentId);

          return (
            <div key={env.environmentId}>
              <button
                type="button"
                onClick={() => toggle(env.environmentId)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--gh-hover-soft)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {isOpen ? (
                    <ChevronDownIcon className="h-4 w-4 shrink-0 text-[var(--gh-ink-muted)]" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-[var(--gh-ink-muted)]" />
                  )}
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--gh-surface-subtle)] text-[var(--gh-ink-secondary)]">
                    <ServerIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-[var(--gh-ink)]">
                        {env.label}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium",
                          connected
                            ? "bg-[var(--gh-green-soft)] text-[var(--gh-green)]"
                            : "bg-[var(--gh-hover)] text-[var(--gh-ink-muted)]",
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            connected ? "bg-[var(--gh-green)]" : "bg-[var(--gh-ink-faint)]",
                          )}
                        />
                        {env.connection.phase}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2.5 text-[11.5px] text-[var(--gh-ink-muted)]">
                      <span>{envSpaces.length} spaces</span>
                      {runningCount > 0 && (
                        <span className="font-medium text-[var(--gh-green)]">
                          {runningCount} running
                        </span>
                      )}
                      {env.displayUrl && (
                        <span className="truncate font-mono text-[11px] text-[var(--gh-ink-faint)]">
                          {env.displayUrl}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {connected && pressure && (
                    <>
                      <span className="hidden items-center gap-1 rounded-lg bg-[var(--gh-surface-subtle)] px-2 py-1 text-[11px] text-[var(--gh-ink-muted)] sm:inline-flex">
                        <HardDriveIcon className="h-3 w-3" />
                        {formatFreeBytes(pressure.diskFreeBytes)}
                      </span>
                      <span
                        className={cn("rounded-lg px-2 py-1 text-[11px] font-medium", badge.tone)}
                      >
                        {badge.label}
                      </span>
                    </>
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] px-4 py-3 pl-11">
                  {pressure && (
                    <div className="mb-3 flex flex-wrap gap-3 text-xs text-[var(--gh-ink-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <CpuIcon className="h-3.5 w-3.5 text-[var(--gh-ink-muted)]" />
                        CPU: <strong className="capitalize">{pressure.cpu}</strong>
                      </span>
                      <span>
                        Memory: <strong className="capitalize">{pressure.memory}</strong>
                      </span>
                      <span>
                        Disk: <strong className="capitalize">{pressure.disk}</strong> (
                        {formatFreeBytes(pressure.diskFreeBytes)})
                      </span>
                      <span>
                        I/O: <strong className="capitalize">{pressure.io}</strong>
                      </span>
                    </div>
                  )}

                  {envSpaces.length === 0 ? (
                    <p className="text-xs text-[var(--gh-ink-muted)]">
                      No active spaces on this machine.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {envSpaces.map((space) => (
                        <div
                          key={space.key}
                          className="flex items-center justify-between rounded-lg bg-[var(--gh-surface)] px-3 py-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => actions.navigateSpace(space.key)}
                            className="flex min-w-0 items-center gap-2 font-medium text-[var(--gh-ink)] hover:text-[var(--gh-accent)]"
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                space.isRunning
                                  ? "bg-[var(--gh-green)] gh-dot-running"
                                  : "bg-[var(--gh-border-strong)]",
                              )}
                            />
                            <span className="truncate">{space.title}</span>
                          </button>
                          <span className="text-[11px] text-[var(--gh-ink-muted)]">
                            {space.runningCount > 0
                              ? `${space.runningCount} running`
                              : `${space.threads.length} chats · ${formatRelativeTime(space.latestActivityAt)}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PulseDevicesPanel() {
  const { environments } = useEnvironments();
  const navigate = useNavigate();
  const connectedEnvs = environments.filter((env) => env.connection.phase === "connected");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--gh-ink-muted)]">
          Live iOS simulators, Android emulators, and connected devices reported by T3’s device hub.
        </p>
        <button
          type="button"
          onClick={() => void navigate({ to: "/settings/devices" })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
        >
          <SettingsIcon className="h-3.5 w-3.5" />
          <span>Device settings</span>
        </button>
      </div>

      {connectedEnvs.length === 0 ? (
        <div className="gh-card rounded-2xl p-8 text-center text-xs text-[var(--gh-ink-muted)]">
          No connected machines to inspect devices on.
        </div>
      ) : (
        <div className="space-y-4">
          {connectedEnvs.map((env) => (
            <EnvironmentDevicesCard key={env.environmentId} env={env} />
          ))}
        </div>
      )}
    </div>
  );
}

function EnvironmentDevicesCard({ env }: { readonly env: EnvironmentPresentation }) {
  const navigate = useNavigate();
  const { state, loaded, error, refresh } = useDeviceState(env.environmentId);
  const shutdownCmd = useAtomCommand(deviceEnvironment.shutdown, { reportFailure: false });
  const listCmd = useAtomCommand(deviceEnvironment.list, { reportFailure: false });

  const [collapsedHosts, setCollapsedHosts] = useState<ReadonlySet<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [shuttingDownId, setShuttingDownId] = useState<string | null>(null);

  const toggleHost = (hostId: string) => {
    setCollapsedHosts((prev) => {
      const next = new Set(prev);
      if (next.has(hostId)) next.delete(hostId);
      else next.add(hostId);
      return next;
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      refresh();
      await listCmd({ environmentId: env.environmentId, input: {} });
    } finally {
      setRefreshing(false);
    }
  };

  const handleShutdown = async (device: DeviceSummary) => {
    const key = `${device.hostId}:${device.id}`;
    setShuttingDownId(key);
    try {
      await shutdownCmd({
        environmentId: env.environmentId,
        input: { hostId: device.hostId, deviceId: device.id, platform: device.platform },
      });
    } finally {
      setShuttingDownId(null);
    }
  };

  const devicesByHost = useMemo(() => {
    const map = new Map<string, DeviceSummary[]>();
    for (const host of state.hosts) {
      map.set(host.id, []);
    }
    for (const dev of state.devices) {
      const list = map.get(dev.hostId) ?? [];
      list.push(dev);
      map.set(dev.hostId, list);
    }
    return map;
  }, [state.hosts, state.devices]);

  const bootedCount = state.devices.filter((d) => d.booted).length;
  const activeSessions = state.sessions.length;
  const isDisabled = loaded && state.hostStatus === "disabled";

  return (
    <section className="gh-card overflow-hidden rounded-2xl">
      <div className="gh-card-header flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <MonitorIcon className="h-4 w-4 text-[var(--gh-ink-muted)]" />
          <span className="text-[13.5px] font-semibold text-[var(--gh-ink)]">{env.label}</span>
          {!loaded ? (
            <Loader2Icon className="h-3.5 w-3.5 animate-spin text-[var(--gh-ink-muted)]" />
          ) : isDisabled ? (
            <span className="rounded-full bg-[var(--gh-hover)] px-2 py-0.5 text-[10.5px] text-[var(--gh-ink-muted)]">
              Device support off
            </span>
          ) : (
            <span className="rounded-full bg-[var(--gh-green-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--gh-green)]">
              {bootedCount} booted · {state.devices.length} total
            </span>
          )}
          {activeSessions > 0 && (
            <span className="rounded-full bg-[var(--gh-blue-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--gh-blue)]">
              {activeSessions} active {activeSessions === 1 ? "session" : "sessions"}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
        >
          <RefreshCwIcon className={cn("h-3 w-3", refreshing && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div className="px-4 py-4 text-xs text-[var(--gh-red)]">{error}</div>
      ) : isDisabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-5">
          <p className="text-xs text-[var(--gh-ink-muted)]">
            Device support is turned off on {env.label}. Enable it to inspect and control iOS
            simulators and Android emulators here.
          </p>
          <button
            type="button"
            onClick={() => void navigate({ to: "/settings/devices" })}
            className="rounded-xl bg-[var(--gh-ink)] px-3 py-1.5 text-xs font-medium text-[var(--gh-canvas)] hover:opacity-90"
          >
            Enable in Settings
          </button>
        </div>
      ) : state.devices.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-[var(--gh-ink-muted)]">
          {loaded
            ? "No simulators, emulators, or devices detected on this machine."
            : "Checking device hub…"}
        </div>
      ) : (
        <div className="divide-y divide-[var(--gh-border)]">
          {[...devicesByHost.entries()].map(([hostId, devices]) => {
            const host = state.hosts.find((h) => h.id === hostId);
            const hostLabel = host?.label ?? (hostId === "local" ? "This machine" : hostId);
            const isCollapsed = collapsedHosts.has(hostId);
            const sortedDevices = [...devices].sort(
              (a, b) => Number(b.booted) - Number(a.booted) || a.name.localeCompare(b.name),
            );
            const hostBooted = devices.filter((d) => d.booted).length;

            return (
              <div key={hostId}>
                <button
                  type="button"
                  onClick={() => toggleHost(hostId)}
                  className="flex w-full items-center justify-between gap-2 bg-[var(--gh-surface-subtle)] px-4 py-2.5 text-left transition-colors hover:bg-[var(--gh-hover-soft)]"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--gh-ink)]">
                    {isCollapsed ? (
                      <ChevronRightIcon className="h-3.5 w-3.5 text-[var(--gh-ink-muted)]" />
                    ) : (
                      <ChevronDownIcon className="h-3.5 w-3.5 text-[var(--gh-ink-muted)]" />
                    )}
                    <span>{hostLabel}</span>
                    <span className="font-normal text-[var(--gh-ink-muted)]">
                      ({devices.length})
                    </span>
                  </div>
                  {hostBooted > 0 && (
                    <span className="text-[11px] font-medium text-[var(--gh-green)]">
                      {hostBooted} running
                    </span>
                  )}
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-[var(--gh-border)]/70">
                    {sortedDevices.map((device) => {
                      const dKey = `${device.hostId}:${device.id}`;
                      const session = state.sessions.find(
                        (s) => s.hostId === device.hostId && s.deviceId === device.id,
                      );
                      return (
                        <div
                          key={dKey}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 pl-9 transition-colors hover:bg-[var(--gh-hover-soft)]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                device.booted
                                  ? "bg-[var(--gh-green)] gh-dot-running"
                                  : "bg-[var(--gh-border-strong)]",
                              )}
                            />
                            <SmartphoneIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gh-ink-muted)]" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-medium text-[var(--gh-ink)]">
                                  {device.name}
                                </span>
                                <span className="rounded bg-[var(--gh-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--gh-ink-muted)]">
                                  {device.platform}
                                </span>
                                {device.physical && (
                                  <span className="rounded bg-[var(--gh-blue-soft)] px-1.5 py-0.5 text-[10px] text-[var(--gh-blue)]">
                                    Physical
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--gh-ink-muted)]">
                                {device.version || "OS unknown"}
                                {session ? ` · Live session` : ""}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={cn(
                                "text-[11px] font-medium",
                                device.booted
                                  ? "text-[var(--gh-green)]"
                                  : "text-[var(--gh-ink-faint)]",
                              )}
                            >
                              {device.booted ? "Booted" : "Shutdown"}
                            </span>
                            {device.booted && !device.physical && (
                              <button
                                type="button"
                                disabled={shuttingDownId === dKey}
                                onClick={() => void handleShutdown(device)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface)] px-2 py-1 text-[11px] text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-red-soft)] hover:text-[var(--gh-red)]"
                                title="Shut down simulator"
                              >
                                {shuttingDownId === dKey ? (
                                  <Loader2Icon className="h-3 w-3 animate-spin" />
                                ) : (
                                  <PowerOffIcon className="h-3 w-3" />
                                )}
                                <span>Stop</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function PulseUsagePanel() {
  const navigate = useNavigate();
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [expandedProviders, setExpandedProviders] = useState<ReadonlySet<string>>(() => new Set());

  const windowInput = useMemo(
    () => makeWindow(days, undefined, days === 1 ? "hour" : "day"),
    [days],
  );
  const usage = useUsage(windowInput);
  const merged = usage.shown?.merged ?? usage.merged;

  const toggleProvider = (provider: string) => {
    setExpandedProviders((prev) => {
      const next = new Set(prev);
      if (next.has(provider)) next.delete(provider);
      else next.add(provider);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] p-0.5 text-xs">
          {([1, 7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={cn(
                "rounded-lg px-3 py-1 font-medium transition-colors",
                days === d
                  ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
                  : "text-[var(--gh-ink-muted)] hover:text-[var(--gh-ink)]",
              )}
            >
              {d === 1 ? "24h" : `${d}d`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void usage.refresh(windowInput)}
            disabled={usage.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
          >
            <RefreshCwIcon className={cn("h-3.5 w-3.5", usage.isPending && "animate-spin")} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void navigate({ to: "/usage" })}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
          >
            <span>Full report</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Headline KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="Total spend" value={formatUsd(merged.costUsd)} />
        <KpiCard label="Total tokens" value={formatTokens(merged.totalTokens)} />
        <KpiCard label="Sessions" value={formatCount(merged.sessions)} />
        <KpiCard label="Cache savings" value={formatUsd(merged.costQuality.cacheSavingsUsd)} />
      </div>

      {/* Provider collapsible breakdown */}
      <section className="gh-card overflow-hidden rounded-2xl">
        <div className="gh-card-header flex items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
            <BarChart3Icon className="h-3.5 w-3.5 text-[var(--gh-accent)]" />
            <span>Providers & models</span>
          </div>
          <span className="text-[11px] text-[var(--gh-ink-faint)]">
            {merged.providers.length} active
          </span>
        </div>

        {merged.providers.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[var(--gh-ink-muted)]">
            {usage.isPending
              ? "Loading usage telemetry…"
              : "No usage recorded in this time window yet."}
          </div>
        ) : (
          <div className="divide-y divide-[var(--gh-border)]">
            {merged.providers.map((prov) => {
              const meta = PROVIDER_PRESENTATION[prov.provider];
              const isOpen = expandedProviders.has(prov.provider);
              const models = merged.models.filter((m) => m.provider === prov.provider);

              return (
                <div key={prov.provider}>
                  <button
                    type="button"
                    onClick={() => toggleProvider(prov.provider)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--gh-hover-soft)]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isOpen ? (
                        <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gh-ink-muted)]" />
                      ) : (
                        <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gh-ink-muted)]" />
                      )}
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: meta?.color ?? "var(--gh-accent)" }}
                      />
                      <span className="text-[13px] font-semibold text-[var(--gh-ink)]">
                        {meta?.label ?? prov.provider}
                      </span>
                      <span className="text-xs text-[var(--gh-ink-muted)]">
                        {formatCount(prov.sessions)} sessions
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-4 text-xs">
                      <span className="text-[var(--gh-ink-muted)]">
                        {formatTokens(prov.totalTokens)} tok
                      </span>
                      <span className="w-16 text-right font-semibold text-[var(--gh-ink)]">
                        {formatUsd(prov.costUsd)}
                      </span>
                      <span className="hidden w-12 text-right text-[11px] text-[var(--gh-ink-faint)] sm:inline">
                        {formatPercent(prov.costShare)}
                      </span>
                    </div>
                  </button>

                  {isOpen && models.length > 0 && (
                    <div className="divide-y divide-[var(--gh-border)]/60 border-t border-[var(--gh-border)] bg-[var(--gh-surface-subtle)]">
                      {models.map((m) => (
                        <div
                          key={`${m.provider}:${m.model}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 pl-10 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[12px] font-medium text-[var(--gh-ink)]">
                              {m.model}
                            </span>
                            <span className="ml-2 text-[11px] text-[var(--gh-ink-muted)]">
                              {formatCount(m.records)} turns
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-[11.5px] text-[var(--gh-ink-secondary)]">
                            <span>{formatTokens(m.totalTokens)} tok</span>
                            <span className="w-16 text-right font-medium text-[var(--gh-ink)]">
                              {isModelCostUnknown(m) ? "—" : formatUsd(m.costUsd)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="gh-card rounded-2xl px-4 py-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-[var(--gh-ink-muted)]">
        <ActivityIcon className="h-3 w-3 opacity-60" />
        <span>{label}</span>
      </div>
      <div className="mt-1.5 text-[20px] font-semibold tracking-tight text-[var(--gh-ink)]">
        {value}
      </div>
    </div>
  );
}
