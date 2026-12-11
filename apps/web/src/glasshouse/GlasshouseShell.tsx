import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { useLocation } from "@tanstack/react-router";
import { ArrowLeftIcon, LayoutGridIcon, StarIcon } from "lucide-react";
import { useEffect, useMemo, type ReactNode } from "react";

import { SidebarProvider } from "../components/ui/sidebar";
import { useProjects, useVisibleThreadShells } from "../state/entities";
import { useGlasshouseActions } from "./actions";
import { GlasshouseSidebar } from "./GlasshouseSidebar";
import { HomeView } from "./HomeView";
import { buildGlasshouseWorkspaceModel } from "./model";
import { PulseView } from "./PulseView";
import { SpaceOverviewView, SpacesIndexView } from "./SpacesView";
import { useGlasshouseStore } from "./store";

import "./glasshouse.css";

interface GlasshouseShellProps {
  readonly showSidebar: boolean;
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
}

function parseThreadPathname(pathname: string): ScopedThreadRef | null {
  const parts = pathname.replace(/\/$/, "").split("/");
  if (parts.length !== 3 || parts[0] !== "") return null;
  try {
    const envId = decodeURIComponent(parts[1]!);
    const threadId = decodeURIComponent(parts[2]!);
    if (!envId || !threadId || envId === "settings" || envId === "draft") return null;
    return scopeThreadRef(envId as EnvironmentId, threadId as ThreadId);
  } catch {
    return null;
  }
}

export function GlasshouseShell({ showSidebar, children, overlay }: GlasshouseShellProps) {
  const pathname = useLocation({ select: (loc) => loc.pathname });
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const actions = useGlasshouseActions();

  const surface = useGlasshouseStore((s) => s.surface);
  const dismissedByThreadKey = useGlasshouseStore((s) => s.dismissedByThreadKey);
  const leadOverrideBySpaceKey = useGlasshouseStore((s) => s.leadOverrideBySpaceKey);

  // Scope warm canvas overrides cleanly onto <html> while Glasshouse is mounted.
  useEffect(() => {
    document.documentElement.setAttribute("data-glasshouse", "true");
    return () => {
      document.documentElement.removeAttribute("data-glasshouse");
    };
  }, []);

  const model = useMemo(
    () =>
      buildGlasshouseWorkspaceModel({
        projects,
        threads,
        dismissedByThreadKey,
        leadOverrideBySpaceKey,
      }),
    [projects, threads, dismissedByThreadKey, leadOverrideBySpaceKey],
  );

  // Welcome / full-bleed pages render directly without sidebar chrome.
  if (!showSidebar) {
    return (
      <SidebarProvider defaultOpen={false}>
        <div className="gh-shell flex h-dvh w-full overflow-hidden">{children}</div>
        {overlay}
      </SidebarProvider>
    );
  }

  const isRootRoute = pathname === "/";
  const activeRouteThreadRef = parseThreadPathname(pathname);
  const activeRouteThreadKey = activeRouteThreadRef ? scopedThreadKey(activeRouteThreadRef) : null;
  const activeRouteSpace = activeRouteThreadKey
    ? (model.spaceByThreadKey.get(activeRouteThreadKey) ?? null)
    : null;
  const isActiveRouteLead =
    activeRouteSpace !== null &&
    activeRouteThreadKey !== null &&
    activeRouteSpace.leadThreadKey === activeRouteThreadKey;

  const renderRootSurface = () => {
    switch (surface.kind) {
      case "home":
        return <HomeView model={model} />;
      case "spaces":
        return <SpacesIndexView model={model} />;
      case "space": {
        const space = model.spaceByKey.get(surface.spaceKey);
        return space ? (
          <SpaceOverviewView space={space} model={model} />
        ) : (
          <SpacesIndexView model={model} />
        );
      }
      case "pulse":
        return <PulseView model={model} activeTab={surface.tab} />;
    }
  };

  return (
    /* Keep SidebarProvider mounted so stock T3 thread views & headers calling useSidebar() work seamlessly */
    <SidebarProvider defaultOpen={false}>
      <div className="gh-shell flex h-dvh w-full overflow-hidden">
        <GlasshouseSidebar model={model} />

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--gh-canvas)]">
          {isRootRoute ? (
            renderRootSurface()
          ) : (
            <>
              {/* Minimal Glasshouse breadcrumb strip when inside a stock T3 thread route */}
              {activeRouteSpace && (
                <div className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] px-3.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={actions.navigateHome}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
                    >
                      <ArrowLeftIcon className="h-3 w-3" />
                      <span>Home</span>
                    </button>
                    <span className="text-[var(--gh-ink-faint)]">/</span>
                    <button
                      type="button"
                      onClick={() => actions.navigateSpace(activeRouteSpace.key)}
                      className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-medium text-[var(--gh-ink)] hover:bg-[var(--gh-hover-soft)]"
                    >
                      <LayoutGridIcon className="h-3 w-3 text-[var(--gh-accent)]" />
                      <span>{activeRouteSpace.title}</span>
                    </button>
                    {isActiveRouteLead && (
                      <span className="rounded-md bg-[var(--gh-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gh-accent)]">
                        Lead chat
                      </span>
                    )}
                  </div>

                  {!isActiveRouteLead && activeRouteThreadKey && (
                    <button
                      type="button"
                      onClick={() =>
                        actions.setLeadOverride(activeRouteSpace.key, activeRouteThreadKey)
                      }
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
                    >
                      <StarIcon className="h-3 w-3" />
                      <span>Set as lead</span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>
            </>
          )}
        </main>
      </div>
      {overlay}
    </SidebarProvider>
  );
}

/** Floating pill shown only when the user toggled back to stock T3 UI, so they can re-enter Glasshouse in 1 click. */
export function GlasshouseReturnButton() {
  const setEnabled = useGlasshouseStore((s) => s.setEnabled);
  return (
    <button
      type="button"
      onClick={() => setEnabled(true)}
      className="fixed bottom-3 right-3 z-50 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-md backdrop-blur transition-colors hover:bg-accent"
      title="Return to Glasshouse frontend"
    >
      <span className="flex h-4 w-4 items-center justify-center rounded bg-foreground text-[9px] font-bold text-background">
        G
      </span>
      <span>Glasshouse</span>
    </button>
  );
}
