import {
  ActivityIcon,
  ArchiveIcon,
  CheckIcon,
  FolderPlusIcon,
  HomeIcon,
  LayersIcon,
  LayoutGridIcon,
  MoonIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import { useNavigate, useLocation } from "@tanstack/react-router";

import { openCommandPalette } from "../commandPaletteBus";
import { isElectron } from "../env";
import { useTheme } from "../hooks/useTheme";
import { cn, isMacPlatform } from "../lib/utils";
import { useEnvironments } from "../state/environments";
import { isThreadRoutePathname } from "../threadRoutes";
import { useGlasshouseActions } from "./actions";
import {
  formatRelativeTime,
  isThreadActiveRuntime,
  type GlasshouseSpace,
  type GlasshouseWorkspaceModel,
} from "./model";
import { useGlasshouseStore } from "./store";

interface GlasshouseSidebarProps {
  readonly model: GlasshouseWorkspaceModel;
}

export function GlasshouseSidebar({ model }: GlasshouseSidebarProps) {
  const actions = useGlasshouseActions();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (loc) => loc.pathname });
  const { resolvedTheme, setAppearanceMode } = useTheme();
  const { environments } = useEnvironments();

  const surface = useGlasshouseStore((s) => s.surface);
  const collapsed = useGlasshouseStore((s) => s.sidebarCollapsed);
  const toggleCollapsed = useGlasshouseStore((s) => s.toggleSidebarCollapsed);
  const setEnabled = useGlasshouseStore((s) => s.setEnabled);
  const sentRecentlyByThreadKey = useGlasshouseStore((s) => s.sentRecentlyByThreadKey);
  const setFocusedCardThreadKey = useGlasshouseStore((s) => s.setFocusedCardThreadKey);

  const isOnRoot = pathname === "/";
  const isHomeActive = isOnRoot && surface.kind === "home";
  const isSpacesActive = isOnRoot && (surface.kind === "spaces" || surface.kind === "space");
  const isPulseActive = isOnRoot && surface.kind === "pulse";
  const activeSpaceKey = isOnRoot && surface.kind === "space" ? surface.spaceKey : null;

  const connectedEnvs = environments.filter((env) => env.connection.phase === "connected").length;
  const isMacElectron = isElectron && isMacPlatform(navigator.platform);

  const toggleDarkLight = () => {
    setAppearanceMode(resolvedTheme === "dark" ? "light" : "dark");
  };

  if (collapsed) {
    return (
      <aside className="gh-sidebar flex h-full w-14 shrink-0 flex-col items-center py-3 select-none">
        {isMacElectron && <div className="gh-drag-region h-7 w-full shrink-0" />}
        <button
          type="button"
          onClick={toggleCollapsed}
          className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
          title="Expand sidebar"
        >
          <PanelLeftOpenIcon className="h-4 w-4" />
        </button>

        <nav className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={actions.navigateHome}
            className={cn(
              "relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors",
              isHomeActive
                ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
                : "text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
            )}
            title="Home"
          >
            <HomeIcon className="h-4 w-4" />
            {model.needsYou.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--gh-amber)]" />
            )}
          </button>

          <button
            type="button"
            onClick={actions.navigateSpaces}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-xl transition-colors",
              isSpacesActive
                ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
                : "text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
            )}
            title="Spaces"
          >
            <LayersIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => actions.navigatePulse("machines")}
            className={cn(
              "relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors",
              isPulseActive
                ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
                : "text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
            )}
            title="Pulse"
          >
            <ActivityIcon className="h-4 w-4" />
            {model.totalActiveRuns > 0 && (
              <span className="gh-dot-running absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--gh-green)]" />
            )}
          </button>
        </nav>

        <div className="mt-auto flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={toggleDarkLight}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
            title="Toggle light/dark mode"
          >
            {resolvedTheme === "dark" ? (
              <SunIcon className="h-4 w-4" />
            ) : (
              <MoonIcon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void navigate({ to: "/settings/general" })}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
            title="Settings"
          >
            <SettingsIcon className="h-4 w-4" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="gh-sidebar flex h-full w-[256px] shrink-0 flex-col select-none">
      {/* Top window / brand bar */}
      <div
        className={cn(
          "gh-drag-region flex items-center justify-between gap-2 px-3.5 pb-2",
          isMacElectron ? "pt-9" : "pt-3",
        )}
      >
        <button
          type="button"
          onClick={actions.navigateHome}
          className="gh-no-drag flex items-center gap-2 rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-[var(--gh-hover-soft)]"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--gh-ink)] text-[10px] font-bold tracking-tight text-[var(--gh-canvas)]">
            G
          </span>
          <span className="text-[13.5px] font-semibold tracking-tight text-[var(--gh-ink)]">
            Glasshouse
          </span>
        </button>

        <div className="gh-no-drag flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => openCommandPalette()}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
            title="Search / Command palette (⌘K)"
          >
            <SearchIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleDarkLight}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
            title={resolvedTheme === "dark" ? "Switch to warm light" : "Switch to warm dark"}
          >
            {resolvedTheme === "dark" ? (
              <SunIcon className="h-3.5 w-3.5" />
            ) : (
              <MoonIcon className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
            title="Collapse sidebar"
          >
            <PanelLeftCloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary navigation */}
      <nav className="space-y-0.5 px-2.5 py-1.5">
        <button
          type="button"
          onClick={actions.navigateHome}
          className={cn(
            "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-medium transition-colors",
            isHomeActive
              ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
              : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
          )}
        >
          <span className="flex items-center gap-2.5">
            <HomeIcon className="h-4 w-4 opacity-80" />
            <span>Home</span>
          </span>
          {model.needsYou.length > 0 && (
            <span className="rounded-full bg-[var(--gh-amber-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--gh-amber)]">
              {model.needsYou.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={actions.navigateSpaces}
          className={cn(
            "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-medium transition-colors",
            isSpacesActive
              ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
              : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
          )}
        >
          <span className="flex items-center gap-2.5">
            <LayersIcon className="h-4 w-4 opacity-80" />
            <span>Spaces</span>
          </span>
          <span className="text-[11px] text-[var(--gh-ink-faint)]">{model.spaces.length}</span>
        </button>

        <button
          type="button"
          onClick={() => actions.navigatePulse("machines")}
          className={cn(
            "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-medium transition-colors",
            isPulseActive
              ? "bg-[var(--gh-hover)] text-[var(--gh-ink)]"
              : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
          )}
        >
          <span className="flex items-center gap-2.5">
            <ActivityIcon className="h-4 w-4 opacity-80" />
            <span>Pulse</span>
          </span>
          {model.totalActiveRuns > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-[var(--gh-green)]">
              <span className="gh-dot-running h-1.5 w-1.5 rounded-full bg-[var(--gh-green)]" />
              {model.totalActiveRuns}
            </span>
          )}
        </button>
      </nav>

      {/* Scrollable sidebar lists */}
      <div className="gh-scroll flex-1 space-y-5 overflow-y-auto px-2.5 py-2">
        {/* Needs me section */}
        {model.needsYou.length > 0 && (
          <section>
            <div className="mb-1 flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                Needs me
              </span>
              <span className="text-[11px] font-medium text-[var(--gh-amber)]">
                {model.needsYou.length}
              </span>
            </div>
            <div className="space-y-0.5">
              {model.needsYou.slice(0, 8).map((item) => {
                const showSent = Boolean(sentRecentlyByThreadKey[item.threadKey]);
                const isCurrentThread = isThreadRoutePathname(pathname, item.threadRef);
                return (
                  <button
                    key={item.threadKey}
                    type="button"
                    onClick={() => {
                      if (isHomeActive) {
                        setFocusedCardThreadKey(item.threadKey);
                      } else {
                        actions.openThread(item.threadRef);
                      }
                    }}
                    className={cn(
                      "group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] transition-colors",
                      isCurrentThread
                        ? "bg-[var(--gh-hover)] font-medium text-[var(--gh-ink)]"
                        : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
                    )}
                    title={`${item.spaceTitle} — ${item.thread.title}`}
                  >
                    {showSent ? (
                      <CheckIcon className="h-3 w-3 shrink-0 text-[var(--gh-green)]" />
                    ) : (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          item.kind === "failed"
                            ? "bg-[var(--gh-red)]"
                            : item.kind === "question"
                              ? "bg-[var(--gh-blue)]"
                              : "bg-[var(--gh-amber)]",
                        )}
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate">{item.thread.title}</span>
                    <span className="shrink-0 truncate max-w-[68px] text-[10.5px] text-[var(--gh-ink-faint)]">
                      {item.spaceTitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Spaces section: 1-click opens lead chat, hover swaps dot for grid icon -> Space overview */}
        <section>
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
              Spaces
            </span>
            <button
              type="button"
              onClick={() => openCommandPalette({ open: "add-project" })}
              className="rounded p-0.5 text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
              title="Add project / Space"
            >
              <FolderPlusIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          {model.spaces.length === 0 ? (
            <button
              type="button"
              onClick={() => openCommandPalette({ open: "add-project" })}
              className="w-full rounded-xl border border-dashed border-[var(--gh-border-strong)] px-3 py-2.5 text-left text-xs text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
            >
              + Add a project folder
            </button>
          ) : (
            <div className="space-y-0.5">
              {model.spaces.map((space) => (
                <SpaceSidebarRow
                  key={space.key}
                  space={space}
                  pathname={pathname}
                  isOverviewActive={activeSpaceKey === space.key}
                  onOpenLead={() => actions.openSpaceLead(space)}
                  onOpenOverview={() => actions.navigateSpace(space.key)}
                />
              ))}
            </div>
          )}
        </section>

        {/* De-duplicated Recents section */}
        {model.recentThreads.length > 0 && (
          <section>
            <div className="mb-1 flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                Recents
              </span>
            </div>
            <div className="space-y-0.5">
              {model.recentThreads.map((entry) => {
                const isActive = isThreadRoutePathname(pathname, entry.threadRef);
                const running = isThreadActiveRuntime(entry.thread);
                return (
                  <div
                    key={entry.threadKey}
                    className={cn(
                      "group flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] transition-colors",
                      isActive
                        ? "bg-[var(--gh-hover)] font-medium text-[var(--gh-ink)]"
                        : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => actions.openThread(entry.threadRef)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      title={`${entry.spaceTitle} — ${entry.thread.title}`}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          running
                            ? "bg-[var(--gh-green)] gh-dot-running"
                            : "bg-[var(--gh-border-strong)]",
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate">{entry.thread.title}</span>
                    </button>

                    <span className="shrink-0 text-[10.5px] text-[var(--gh-ink-faint)] group-hover:hidden">
                      {formatRelativeTime(entry.thread.updatedAt)}
                    </span>

                    <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                      <button
                        type="button"
                        onClick={() => void actions.archiveThread(entry.threadRef)}
                        className="rounded p-0.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
                        title="Archive thread"
                      >
                        <ArchiveIcon className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void actions.deleteThread(entry.threadRef)}
                        className="rounded p-0.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-red-soft)] hover:text-[var(--gh-red)]"
                        title="Delete thread"
                      >
                        <Trash2Icon className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Sidebar footer */}
      <div className="border-t border-[var(--gh-border)] px-2.5 py-2">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void navigate({ to: "/settings/general" })}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
            >
              <SettingsIcon className="h-3.5 w-3.5" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => void navigate({ to: "/settings/archived" })}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
              title="Archived threads"
            >
              <ArchiveIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEnabled(false)}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--gh-ink-faint)] transition-colors hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
            title="Switch to stock T3 interface"
          >
            <Undo2Icon className="h-3 w-3" />
            <span>Stock UI</span>
          </button>
        </div>

        <div className="mt-1 flex items-center justify-between px-2 text-[10.5px] text-[var(--gh-ink-faint)]">
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                connectedEnvs > 0 ? "bg-[var(--gh-green)]" : "bg-[var(--gh-amber)]",
              )}
            />
            {connectedEnvs} {connectedEnvs === 1 ? "machine" : "machines"} connected
          </span>
          <span>⌘K</span>
        </div>
      </div>
    </aside>
  );
}

function SpaceSidebarRow({
  space,
  pathname,
  isOverviewActive,
  onOpenLead,
  onOpenOverview,
}: {
  readonly space: GlasshouseSpace;
  readonly pathname: string;
  readonly isOverviewActive: boolean;
  readonly onOpenLead: () => void;
  readonly onOpenOverview: () => void;
}) {
  const isLeadActive =
    space.leadThread !== null &&
    isThreadRoutePathname(pathname, {
      environmentId: space.leadThread.environmentId,
      threadId: space.leadThread.id,
    });

  return (
    <div
      className={cn(
        "group relative flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] transition-colors",
        isOverviewActive || isLeadActive
          ? "bg-[var(--gh-hover)] font-medium text-[var(--gh-ink)]"
          : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
      )}
    >
      {/* Left slot: status dot at rest, swaps to Grid icon on hover to open Space Overview */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenOverview();
        }}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--gh-surface)]"
        title={`Open ${space.title} Space overview`}
      >
        {/* Status dot shown at rest (hidden on row hover) */}
        <span
          className={cn(
            "h-2 w-2 rounded-full group-hover:hidden",
            space.isRunning
              ? "bg-[var(--gh-green)] gh-dot-running"
              : space.needsYouCount > 0
                ? "bg-[var(--gh-amber)]"
                : "bg-[var(--gh-border-strong)]",
          )}
        />
        {/* Grid icon shown on hover */}
        <LayoutGridIcon className="hidden h-3.5 w-3.5 text-[var(--gh-ink)] group-hover:block" />
      </button>

      {/* Main click target: 1-click jumps straight into the Space's lead chat */}
      <button
        type="button"
        onClick={onOpenLead}
        className="flex min-w-0 flex-1 items-center justify-between gap-1.5 text-left"
        title={
          space.leadThread
            ? `Open lead chat: ${space.leadThread.title}`
            : `Open ${space.title} space`
        }
      >
        <span className="truncate">{space.title}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {space.needsYouCount > 0 && (
            <span className="rounded-full bg-[var(--gh-amber-soft)] px-1.5 text-[10px] font-semibold text-[var(--gh-amber)]">
              {space.needsYouCount}
            </span>
          )}
          {space.runningCount > 0 && (
            <span className="text-[10.5px] font-medium text-[var(--gh-green)]">
              {space.runningCount}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
