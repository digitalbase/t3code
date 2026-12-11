import {
  ArrowRightIcon,
  CheckCircle2Icon,
  FolderPlusIcon,
  GitPullRequestIcon,
  LayoutGridIcon,
  SparklesIcon,
} from "lucide-react";
import { useState } from "react";

import { openCommandPalette } from "../commandPaletteBus";
import { cn } from "../lib/utils";
import { useGlasshouseActions } from "./actions";
import { DecisionCard } from "./DecisionCard";
import {
  formatRelativeTime,
  timeOfDayGreeting,
  type GlasshouseWorkspaceModel,
  type NeedsYouKind,
} from "./model";
import { SpaceComposer } from "./SpaceComposer";
import { useGlasshouseStore } from "./store";

type FilterKind = "all" | NeedsYouKind;

const FILTER_TABS: ReadonlyArray<{ readonly id: FilterKind; readonly label: string }> = [
  { id: "all", label: "All" },
  { id: "approval", label: "Approvals" },
  { id: "question", label: "Questions" },
  { id: "plan", label: "Plans" },
  { id: "reply", label: "Ready" },
];

interface HomeViewProps {
  readonly model: GlasshouseWorkspaceModel;
}

export function HomeView({ model }: HomeViewProps) {
  const actions = useGlasshouseActions();
  const [filter, setFilter] = useState<FilterKind>("all");
  const focusedCardThreadKey = useGlasshouseStore((s) => s.focusedCardThreadKey);
  const setFocusedCardThreadKey = useGlasshouseStore((s) => s.setFocusedCardThreadKey);

  const filteredNeedsYou =
    filter === "all" ? model.needsYou : model.needsYou.filter((item) => item.kind === filter);

  const subtitleParts: string[] = [];
  if (model.needsYou.length > 0) {
    subtitleParts.push(
      `${model.needsYou.length} ${model.needsYou.length === 1 ? "thing needs" : "things need"} you`,
    );
  }
  if (model.runningSpaces.length > 0) {
    subtitleParts.push(
      `${model.runningSpaces.length} ${model.runningSpaces.length === 1 ? "space" : "spaces"} running`,
    );
  }
  const subtitle =
    subtitleParts.length > 0
      ? subtitleParts.join(" · ")
      : model.spaces.length > 0
        ? "Everything is calm and up to date"
        : "Add a project to start running agents";

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div className="gh-scroll flex-1 overflow-y-auto px-6 pt-8 pb-36 lg:px-10">
        <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10">
          {/* Left column: Greeting, Needs-you quick index, Running spaces */}
          <div className="space-y-7">
            <header className="space-y-1.5">
              <h1 className="text-[26px] font-semibold tracking-tight text-[var(--gh-ink)]">
                {timeOfDayGreeting()}
              </h1>
              <p className="text-[13.5px] text-[var(--gh-ink-muted)]">{subtitle}</p>
            </header>

            {/* Quick Needs-you index */}
            {model.needsYou.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                    Needs you
                  </h2>
                  <span className="text-xs font-medium text-[var(--gh-amber)]">
                    {model.needsYou.length}
                  </span>
                </div>
                <div className="gh-card divide-y divide-[var(--gh-border)] overflow-hidden rounded-2xl">
                  {model.needsYou.slice(0, 6).map((item) => (
                    <button
                      key={item.threadKey}
                      type="button"
                      onClick={() => {
                        setFilter("all");
                        setFocusedCardThreadKey(item.threadKey);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--gh-hover-soft)]",
                        focusedCardThreadKey === item.threadKey && "bg-[var(--gh-hover-soft)]",
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          item.kind === "failed"
                            ? "bg-[var(--gh-red)]"
                            : item.kind === "question"
                              ? "bg-[var(--gh-blue)]"
                              : item.kind === "reply"
                                ? "bg-[var(--gh-green)]"
                                : "bg-[var(--gh-amber)]",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-medium text-[var(--gh-ink)]">
                          {item.thread.title}
                        </div>
                        <div className="truncate text-[11px] text-[var(--gh-ink-muted)]">
                          {item.spaceTitle} · {formatRelativeTime(item.updatedAt)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Running spaces */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--gh-ink-muted)]">
                  {model.runningSpaces.length > 0 ? "Running spaces" : "Spaces"}
                </h2>
                <button
                  type="button"
                  onClick={actions.navigateSpaces}
                  className="text-xs text-[var(--gh-ink-muted)] hover:text-[var(--gh-ink)]"
                >
                  View all
                </button>
              </div>

              {model.spaces.length === 0 ? (
                <div className="gh-card rounded-2xl p-4">
                  <p className="text-xs leading-relaxed text-[var(--gh-ink-muted)]">
                    Spaces group each project’s lead chat, delegated runs, and open pull requests.
                  </p>
                  <button
                    type="button"
                    onClick={() => openCommandPalette({ open: "add-project" })}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--gh-ink)] px-3 py-1.5 text-xs font-medium text-[var(--gh-canvas)] hover:opacity-90"
                  >
                    <FolderPlusIcon className="h-3.5 w-3.5" />
                    Add a project
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {(model.runningSpaces.length > 0
                    ? model.runningSpaces
                    : model.spaces.slice(0, 4)
                  ).map((space) => (
                    <div
                      key={space.key}
                      className="gh-card group rounded-2xl p-3.5 transition-colors hover:border-[var(--gh-border-strong)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => actions.openSpaceLead(space)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                space.isRunning
                                  ? "bg-[var(--gh-green)] gh-dot-running"
                                  : "bg-[var(--gh-border-strong)]",
                              )}
                            />
                            <span className="truncate text-[13px] font-semibold text-[var(--gh-ink)] group-hover:text-[var(--gh-accent)] transition-colors">
                              {space.title}
                            </span>
                          </div>
                          <p className="mt-1 truncate pl-4 text-xs text-[var(--gh-ink-muted)]">
                            {space.runningThreads[0]?.title ??
                              space.leadThread?.title ??
                              "No chats yet"}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => actions.navigateSpace(space.key)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
                          title={`Open ${space.title} overview`}
                        >
                          <LayoutGridIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center gap-3 pl-4 text-[11px] text-[var(--gh-ink-muted)]">
                        {space.runningCount > 0 ? (
                          <span className="font-medium text-[var(--gh-green)]">
                            {space.runningCount} running
                          </span>
                        ) : (
                          <span>{space.threads.length} chats</span>
                        )}
                        {space.openPrs.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <GitPullRequestIcon className="h-3 w-3" />
                            {space.openPrs.length} open
                          </span>
                        )}
                        <span className="ml-auto">
                          {formatRelativeTime(space.latestActivityAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right column: Shared DecisionCard stack */}
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {FILTER_TABS.map((tab) => {
                  const count =
                    tab.id === "all"
                      ? model.needsYou.length
                      : model.needsYou.filter((i) => i.kind === tab.id).length;
                  if (tab.id !== "all" && count === 0) return null;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                        filter === tab.id
                          ? "bg-[var(--gh-ink)] text-[var(--gh-canvas)]"
                          : "border border-[var(--gh-border)] bg-[var(--gh-surface)] text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)]",
                      )}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={cn(
                          "text-[10.5px]",
                          filter === tab.id ? "opacity-75" : "text-[var(--gh-ink-muted)]",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredNeedsYou.length > 0 ? (
              <div className="space-y-4">
                {filteredNeedsYou.map((item) => (
                  <DecisionCard
                    key={item.threadKey}
                    item={item}
                    highlighted={focusedCardThreadKey === item.threadKey}
                  />
                ))}
              </div>
            ) : (
              <div className="gh-card flex flex-col items-center justify-center rounded-2xl px-8 py-14 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--gh-green-soft)] text-[var(--gh-green)]">
                  {model.spaces.length > 0 ? (
                    <CheckCircle2Icon className="h-5 w-5" />
                  ) : (
                    <SparklesIcon className="h-5 w-5" />
                  )}
                </div>
                <h3 className="text-[15px] font-semibold text-[var(--gh-ink)]">
                  {model.spaces.length > 0
                    ? "Nothing needs you right now"
                    : "Welcome to Glasshouse"}
                </h3>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--gh-ink-muted)]">
                  {model.spaces.length > 0
                    ? "Approvals, agent questions, proposed plans, and completed runs will show up right here so you can handle them inline."
                    : "Start by adding a project folder. Every project becomes a Space with a lead chat, active runs, and live PRs."}
                </p>
                {model.spaces.length > 0 && model.spaces[0] && (
                  <button
                    type="button"
                    onClick={() => actions.openSpaceLead(model.spaces[0]!)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--gh-ink)] hover:bg-[var(--gh-hover-soft)]"
                  >
                    <span>Jump into {model.spaces[0].title}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating bottom composer pill */}
      {model.spaces.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--gh-canvas)] via-[var(--gh-canvas)]/92 to-transparent px-6 pb-5 pt-8">
          <div className="pointer-events-auto">
            <SpaceComposer spaces={model.spaces} variant="floating" />
          </div>
        </div>
      )}
    </div>
  );
}
