import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FolderPlusIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import { openCommandPalette } from "../commandPaletteBus";
import { cn } from "../lib/utils";
import { useEnvironments } from "../state/environments";
import { useGlasshouseActions } from "./actions";
import { DecisionCard } from "./DecisionCard";
import {
  formatRelativeTime,
  isThreadActiveRuntime,
  shortPath,
  type GlasshouseSpace,
  type GlasshouseWorkspaceModel,
} from "./model";
import { SpaceComposer } from "./SpaceComposer";

export function SpacesIndexView({ model }: { readonly model: GlasshouseWorkspaceModel }) {
  const actions = useGlasshouseActions();
  const [query, setQuery] = useState("");
  const { presentationById } = useEnvironments();

  const trimmed = query.trim().toLowerCase();
  const visibleSpaces = trimmed
    ? model.spaces.filter(
        (space) =>
          space.title.toLowerCase().includes(trimmed) ||
          space.workspaceRoot.toLowerCase().includes(trimmed),
      )
    : model.spaces;

  return (
    <div className="gh-scroll h-full overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-[1140px] space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-[var(--gh-ink)]">
              Spaces
            </h1>
            <p className="mt-1 text-[13px] text-[var(--gh-ink-muted)]">
              Click a space to inspect catch-up, chats, and open PRs — or jump straight to its lead
              chat.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--gh-ink-faint)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter spaces…"
                className="w-48 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--gh-ink)] placeholder:text-[var(--gh-ink-faint)] focus:border-[var(--gh-accent)] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => openCommandPalette({ open: "add-project" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gh-ink)] px-3 py-1.5 text-xs font-medium text-[var(--gh-canvas)] hover:opacity-90"
            >
              <FolderPlusIcon className="h-3.5 w-3.5" />
              <span>Add space</span>
            </button>
          </div>
        </header>

        {visibleSpaces.length === 0 ? (
          <div className="gh-card rounded-2xl p-10 text-center">
            <p className="text-sm font-medium text-[var(--gh-ink)]">
              {model.spaces.length === 0 ? "No spaces yet" : "No matching spaces"}
            </p>
            <p className="mt-1 text-xs text-[var(--gh-ink-muted)]">
              Add any project directory to create a Space.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleSpaces.map((space) => {
              const envLabel = presentationById.get(space.environmentId)?.entry.target.label;
              return (
                <div
                  key={space.key}
                  className="gh-card group flex flex-col justify-between rounded-2xl p-4 transition-all hover:border-[var(--gh-border-strong)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => actions.navigateSpace(space.key)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              space.isRunning
                                ? "bg-[var(--gh-green)] gh-dot-running"
                                : space.needsYouCount > 0
                                  ? "bg-[var(--gh-amber)]"
                                  : "bg-[var(--gh-border-strong)]",
                            )}
                          />
                          <h2 className="truncate text-[14.5px] font-semibold text-[var(--gh-ink)] group-hover:text-[var(--gh-accent)] transition-colors">
                            {space.title}
                          </h2>
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-[var(--gh-ink-faint)]">
                          {shortPath(space.workspaceRoot)}
                        </p>
                      </button>

                      {envLabel && (
                        <span className="shrink-0 rounded-md bg-[var(--gh-surface-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--gh-ink-muted)]">
                          {envLabel}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 rounded-xl bg-[var(--gh-surface-subtle)] px-3 py-2">
                      <div className="text-[10.5px] font-medium uppercase tracking-wide text-[var(--gh-ink-faint)]">
                        Lead chat
                      </div>
                      <div className="mt-0.5 truncate text-xs font-medium text-[var(--gh-ink-secondary)]">
                        {space.leadThread?.title ?? "No active thread yet"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--gh-border)] pt-3">
                    <div className="flex items-center gap-2.5 text-[11px] text-[var(--gh-ink-muted)]">
                      <span>{space.threads.length} chats</span>
                      {space.needsYouCount > 0 && (
                        <span className="font-semibold text-[var(--gh-amber)]">
                          {space.needsYouCount} needs you
                        </span>
                      )}
                      {space.openPrs.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <GitPullRequestIcon className="h-3 w-3" />
                          {space.openPrs.length}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => actions.navigateSpace(space.key)}
                        className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
                      >
                        Overview
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.openSpaceLead(space)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--gh-hover-soft)] px-2 py-1 text-[11px] font-medium text-[var(--gh-ink)] hover:bg-[var(--gh-hover)]"
                      >
                        <span>Lead</span>
                        <ArrowUpRightIcon className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface SpaceOverviewViewProps {
  readonly space: GlasshouseSpace;
  readonly model: GlasshouseWorkspaceModel;
}

export function SpaceOverviewView({ space, model }: SpaceOverviewViewProps) {
  const actions = useGlasshouseActions();
  const { presentationById } = useEnvironments();
  const envLabel = presentationById.get(space.environmentId)?.entry.target.label;

  const spaceNeedsYou = model.needsYouBySpaceKey.get(space.key) ?? [];

  // Build concise catch-up summary
  const catchupItems: string[] = [];
  if (space.runningCount > 0) {
    catchupItems.push(
      `${space.runningCount} ${space.runningCount === 1 ? "agent is" : "agents are"} actively running`,
    );
  }
  if (spaceNeedsYou.length > 0) {
    catchupItems.push(
      `${spaceNeedsYou.length} ${spaceNeedsYou.length === 1 ? "decision waits" : "decisions wait"} on you`,
    );
  }
  if (space.openPrs.length > 0) {
    catchupItems.push(
      `${space.openPrs.length} open ${space.openPrs.length === 1 ? "PR" : "PRs"} tracked`,
    );
  }
  if (catchupItems.length === 0) {
    catchupItems.push(
      space.threads.length > 0
        ? `All ${space.threads.length} active chats are quiet — last touched ${formatRelativeTime(space.latestActivityAt)}`
        : "Fresh space ready for your first prompt",
    );
  }

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div className="gh-scroll flex-1 overflow-y-auto px-6 pt-6 pb-36 lg:px-10">
        <div className="mx-auto max-w-[1060px] space-y-6">
          {/* Header */}
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[var(--gh-ink-muted)]">
                <button
                  type="button"
                  onClick={actions.navigateSpaces}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
                >
                  <ArrowLeftIcon className="h-3 w-3" />
                  <span>Spaces</span>
                </button>
                <span>/</span>
                {envLabel && <span>{envLabel}</span>}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[24px] font-semibold tracking-tight text-[var(--gh-ink)]">
                  {space.title}
                </h1>
                {space.isRunning && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gh-green-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--gh-green)]">
                    <span className="gh-dot-running h-1.5 w-1.5 rounded-full bg-[var(--gh-green)]" />
                    {space.runningCount} running
                  </span>
                )}
              </div>

              <p className="font-mono text-xs text-[var(--gh-ink-faint)]">{space.workspaceRoot}</p>
            </div>

            <div className="flex items-center gap-2">
              {space.leadThread && (
                <button
                  type="button"
                  onClick={() => actions.openSpaceLead(space)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gh-ink)] px-3.5 py-2 text-xs font-medium text-[var(--gh-canvas)] hover:opacity-90"
                >
                  <MessageSquareIcon className="h-3.5 w-3.5" />
                  <span>Open lead chat</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void actions.openNewThreadDraft(space.projectRef)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface)] px-3 py-2 text-xs font-medium text-[var(--gh-ink)] hover:bg-[var(--gh-hover-soft)]"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>New thread</span>
              </button>
            </div>
          </header>

          {/* Catch-up banner */}
          <section className="gh-card rounded-2xl px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                <LayoutGridIcon className="h-3.5 w-3.5 text-[var(--gh-accent)]" />
                <span>Catch-up</span>
              </div>
              <span className="text-[11px] text-[var(--gh-ink-faint)]">
                Updated {formatRelativeTime(space.latestActivityAt)}
              </span>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--gh-ink-secondary)]">
              {catchupItems.join(" · ")}.
              {space.leadThread?.source.latestVisibleMessage?.text ? (
                <span className="mt-1 block line-clamp-2 text-xs text-[var(--gh-ink-muted)]">
                  Latest in lead chat: “{space.leadThread.source.latestVisibleMessage.text.trim()}”
                </span>
              ) : null}
            </p>
          </section>

          {/* Shared DecisionCard section for this Space */}
          {spaceNeedsYou.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                  Needs you in {space.title}
                </h2>
                <span className="text-xs font-medium text-[var(--gh-amber)]">
                  {spaceNeedsYou.length}
                </span>
              </div>
              <div className="space-y-3.5">
                {spaceNeedsYou.map((item) => (
                  <DecisionCard key={item.threadKey} item={item} hideSpaceBadge />
                ))}
              </div>
            </section>
          )}

          {/* Two-column body: Active chats + Open PRs */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            {/* Active chats */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                  Active chats
                </h2>
                <span className="text-xs text-[var(--gh-ink-faint)]">
                  {space.threads.length} total
                </span>
              </div>

              {space.rootThreads.length === 0 ? (
                <div className="gh-card rounded-2xl p-6 text-center text-xs text-[var(--gh-ink-muted)]">
                  No chats yet. Send a message below to start the lead chat for {space.title}.
                </div>
              ) : (
                <div className="gh-card divide-y divide-[var(--gh-border)] overflow-hidden rounded-2xl">
                  {space.rootThreads.map((thread) => {
                    const ref = scopeThreadRef(thread.environmentId, thread.id);
                    const tKey = scopedThreadKey(ref);
                    const isLead = space.leadThreadKey === tKey;
                    const children = space.childThreadsByParentKey.get(tKey) ?? [];
                    return (
                      <div key={tKey}>
                        <SpaceThreadRow
                          thread={thread}
                          isLead={isLead}
                          onOpen={() => actions.openThread(ref)}
                          onMakeLead={() => actions.setLeadOverride(space.key, tKey)}
                          onArchive={() => void actions.archiveThread(ref)}
                          onDelete={() => void actions.deleteThread(ref)}
                        />
                        {children.length > 0 && (
                          <div className="border-t border-[var(--gh-border)]/60 bg-[var(--gh-surface-subtle)] pl-7">
                            {children.map((child) => {
                              const childRef = scopeThreadRef(child.environmentId, child.id);
                              const childKey = scopedThreadKey(childRef);
                              return (
                                <SpaceThreadRow
                                  key={childKey}
                                  thread={child}
                                  isLead={false}
                                  isChild
                                  onOpen={() => actions.openThread(childRef)}
                                  onMakeLead={() => actions.setLeadOverride(space.key, childKey)}
                                  onArchive={() => void actions.archiveThread(childRef)}
                                  onDelete={() => void actions.deleteThread(childRef)}
                                />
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

            {/* Open PRs */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                  Open PRs
                </h2>
                <span className="text-xs text-[var(--gh-ink-faint)]">{space.openPrs.length}</span>
              </div>

              {space.openPrs.length === 0 ? (
                <div className="gh-card rounded-2xl p-5 text-xs text-[var(--gh-ink-muted)]">
                  No open pull requests linked to active threads in this space.
                </div>
              ) : (
                <div className="gh-card divide-y divide-[var(--gh-border)] overflow-hidden rounded-2xl">
                  {space.openPrs.map((pr) => (
                    <div key={pr.key} className="space-y-1.5 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={pr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group flex min-w-0 items-start gap-2 text-left"
                        >
                          <GitPullRequestIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--gh-green)]" />
                          <span className="text-[12.5px] font-medium leading-snug text-[var(--gh-ink)] group-hover:text-[var(--gh-accent)]">
                            #{pr.number} {pr.title}
                          </span>
                        </a>
                        <a
                          href={pr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 rounded p-1 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
                          title="Open PR in browser"
                        >
                          <ExternalLinkIcon className="h-3 w-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-5 text-[11px] text-[var(--gh-ink-muted)]">
                        {pr.isDraft && (
                          <span className="rounded bg-[var(--gh-hover)] px-1.5 py-0.5 text-[10px]">
                            Draft
                          </span>
                        )}
                        {pr.checksState === "passing" && (
                          <span className="inline-flex items-center gap-1 text-[var(--gh-green)]">
                            <CheckCircle2Icon className="h-3 w-3" />
                            Checks passing
                          </span>
                        )}
                        {pr.checksState === "failing" && (
                          <span className="text-[var(--gh-red)]">Checks failing</span>
                        )}
                        {pr.checksState === "pending" && (
                          <span className="text-[var(--gh-amber)]">Checks running</span>
                        )}
                        <button
                          type="button"
                          onClick={() => actions.openThread(pr.threadRef)}
                          className="ml-auto truncate max-w-[140px] text-[var(--gh-ink-secondary)] hover:text-[var(--gh-accent)]"
                        >
                          {pr.threadTitle}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Docked Space Composer reusing T3 attachment upload pipeline */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--gh-canvas)] via-[var(--gh-canvas)]/94 to-transparent px-6 pb-5 pt-8 lg:px-10">
        <div className="pointer-events-auto mx-auto max-w-[1060px]">
          <SpaceComposer spaces={model.spaces} fixedSpace={space} variant="docked" />
        </div>
      </div>
    </div>
  );
}

function SpaceThreadRow({
  thread,
  isLead,
  isChild = false,
  onOpen,
  onMakeLead,
  onArchive,
  onDelete,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly isLead: boolean;
  readonly isChild?: boolean;
  readonly onOpen: () => void;
  readonly onMakeLead: () => void;
  readonly onArchive: () => void;
  readonly onDelete: () => void;
}) {
  const running = isThreadActiveRuntime(thread);
  return (
    <div className="group flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[var(--gh-hover-soft)]">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <span
          className={cn(
            "h-2 w-2 shrink-0 rounded-full",
            running
              ? "bg-[var(--gh-green)] gh-dot-running"
              : thread.hasPendingApprovals || thread.hasPendingUserInput
                ? "bg-[var(--gh-amber)]"
                : thread.runtime?.status === "failed"
                  ? "bg-[var(--gh-red)]"
                  : "bg-[var(--gh-border-strong)]",
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] font-medium text-[var(--gh-ink)]">
              {thread.title}
            </span>
            {isLead && (
              <span className="shrink-0 rounded-md bg-[var(--gh-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gh-accent)]">
                Lead
              </span>
            )}
            {isChild && (
              <span className="shrink-0 rounded-md bg-[var(--gh-hover)] px-1.5 py-0.5 text-[10px] text-[var(--gh-ink-muted)]">
                Sub-chat
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--gh-ink-muted)]">
            {thread.branch && (
              <span className="inline-flex items-center gap-1 font-mono">
                <GitBranchIcon className="h-2.5 w-2.5" />
                <span className="max-w-[140px] truncate">{thread.branch}</span>
              </span>
            )}
            <span>{formatRelativeTime(thread.updatedAt)}</span>
            {running && <span className="font-medium text-[var(--gh-green)]">Running</span>}
          </div>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        {!isLead && !isChild && (
          <button
            type="button"
            onClick={onMakeLead}
            className="rounded-lg p-1.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-surface)] hover:text-[var(--gh-accent)]"
            title="Make lead chat"
          >
            <StarIcon className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onArchive}
          className="rounded-lg p-1.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-surface)] hover:text-[var(--gh-ink)]"
          title="Archive thread"
        >
          <ArchiveIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-lg p-1.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-red-soft)] hover:text-[var(--gh-red)]"
          title="Delete thread"
        >
          <Trash2Icon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
