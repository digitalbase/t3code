import {
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { visibleThreadPullRequests } from "@t3tools/client-runtime/thread-pull-requests";
import type {
  EnvironmentId,
  ProjectId,
  PullRequestSummary,
  ScopedProjectRef,
  ScopedThreadRef,
} from "@t3tools/contracts";

import { threadPullRequestLinkToSummary } from "../state/pullRequests";
import type { DismissedRecord } from "./store";

export type NeedsYouKind = "approval" | "question" | "plan" | "failed" | "reply";

export interface SpaceOpenPr {
  readonly key: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly repository: string;
  readonly state: "open" | "closed" | "merged";
  readonly isDraft?: boolean;
  readonly checksState?: PullRequestSummary["checksState"];
  readonly reviewDecision?: PullRequestSummary["reviewDecision"];
  readonly headBranch?: string | null;
  readonly updatedAt: string;
  readonly threadRef: ScopedThreadRef;
  readonly threadTitle: string;
}

export interface GlasshouseSpace {
  readonly key: string;
  readonly project: EnvironmentProject;
  readonly projectRef: ScopedProjectRef;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly title: string;
  readonly workspaceRoot: string;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly rootThreads: ReadonlyArray<EnvironmentThreadShell>;
  readonly childThreadsByParentKey: ReadonlyMap<string, ReadonlyArray<EnvironmentThreadShell>>;
  readonly leadThread: EnvironmentThreadShell | null;
  readonly leadThreadKey: string | null;
  readonly runningThreads: ReadonlyArray<EnvironmentThreadShell>;
  readonly runningCount: number;
  readonly needsYouCount: number;
  readonly openPrs: ReadonlyArray<SpaceOpenPr>;
  readonly latestActivityAt: string;
  readonly isRunning: boolean;
}

export interface NeedsYouItem {
  readonly threadKey: string;
  readonly threadRef: ScopedThreadRef;
  readonly thread: EnvironmentThreadShell;
  readonly spaceKey: string;
  readonly spaceTitle: string;
  readonly kind: NeedsYouKind;
  readonly priority: number;
  readonly activityStamp: string;
  readonly updatedAt: string;
  readonly summary: string;
}

export function isThreadActiveRuntime(thread: EnvironmentThreadShell): boolean {
  const status = thread.runtime?.status;
  return (
    status === "preparing" ||
    status === "queued" ||
    status === "starting" ||
    status === "running" ||
    status === "waiting" ||
    thread.remoteWorking === true ||
    (thread.runningSubagentCount ?? 0) > 0
  );
}

export function isThreadLiveVisible(thread: EnvironmentThreadShell): boolean {
  return thread.archivedAt === null && thread.deletedAt === null;
}

export function threadActivityStamp(thread: EnvironmentThreadShell): string {
  return [
    thread.updatedAt,
    thread.latestRun?.runId ?? "",
    thread.latestRun?.status ?? "",
    thread.hasPendingApprovals ? "A" : "",
    thread.hasPendingUserInput ? "Q" : "",
    thread.pendingUserInputAt ?? "",
    thread.pendingSubagentRequest ?? "",
    thread.hasActionableProposedPlan ? "P" : "",
  ].join("|");
}

function isSnoozedActive(thread: EnvironmentThreadShell, nowMs: number): boolean {
  if (!thread.snoozedUntil) return false;
  const until = Date.parse(thread.snoozedUntil);
  return Number.isFinite(until) && until > nowMs;
}

function isDismissedCurrently(
  dismissed: DismissedRecord | undefined,
  activityStamp: string,
  nowMs: number,
): boolean {
  if (!dismissed) return false;
  if (dismissed.activityStamp !== activityStamp) return false;
  if (dismissed.reason === "snooze" && dismissed.snoozedUntil !== undefined) {
    return dismissed.snoozedUntil > nowMs;
  }
  return true;
}

export function classifyNeedsYou(
  thread: EnvironmentThreadShell,
  nowMs: number,
): { readonly kind: NeedsYouKind; readonly priority: number; readonly summary: string } | null {
  if (!isThreadLiveVisible(thread)) return null;

  if (thread.hasPendingApprovals || thread.pendingSubagentRequest === "approval") {
    return {
      kind: "approval",
      priority: 0,
      summary:
        thread.pendingSubagentRequest === "approval" && !thread.hasPendingApprovals
          ? "A delegated agent is waiting for your approval"
          : "Waiting for your approval to continue",
    };
  }

  if (thread.hasPendingUserInput || thread.pendingSubagentRequest === "user_input") {
    return {
      kind: "question",
      priority: 1,
      summary:
        thread.pendingSubagentRequest === "user_input" && !thread.hasPendingUserInput
          ? "A delegated agent asked a question"
          : "Waiting on your answer",
    };
  }

  if (isSnoozedActive(thread, nowMs)) return null;
  if (thread.settledOverride === "settled") return null;

  if (thread.hasActionableProposedPlan) {
    return {
      kind: "plan",
      priority: 2,
      summary: "Proposed a plan for your review",
    };
  }

  if (thread.runtime?.status === "failed") {
    return {
      kind: "failed",
      priority: 3,
      summary: thread.runtime.lastError || "Last run ended with an error",
    };
  }

  // If the agent finished a run and hasn't been visited since completion (or was explicitly unsettled),
  // surface it as a ready reply for catch-up.
  if (
    !isThreadActiveRuntime(thread) &&
    thread.latestRun !== null &&
    (thread.latestRun.status === "completed" || thread.latestRun.status === "interrupted")
  ) {
    const completedAt = thread.latestRun.completedAt ?? thread.updatedAt;
    const completedMs = Date.parse(completedAt);
    const visitedMs = thread.lastVisitedAt ? Date.parse(thread.lastVisitedAt) : 0;
    const userSentMs = thread.latestUserMessageAt ? Date.parse(thread.latestUserMessageAt) : 0;
    const isUnreadReply =
      Number.isFinite(completedMs) &&
      completedMs > visitedMs &&
      completedMs >= userSentMs &&
      nowMs - completedMs < 14 * 24 * 60 * 60 * 1000;

    if (isUnreadReply || thread.settledOverride === "active") {
      return {
        kind: "reply",
        priority: 4,
        summary:
          thread.source.latestVisibleMessage?.text?.trim() ||
          (thread.latestRun.status === "interrupted"
            ? "Run was interrupted"
            : "Finished work and waiting for next steps"),
      };
    }
  }

  return null;
}

function compareDescIso(a: string | null | undefined, b: string | null | undefined): number {
  const ta = a ? Date.parse(a) : 0;
  const tb = b ? Date.parse(b) : 0;
  return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
}

function isChildThread(thread: EnvironmentThreadShell): boolean {
  return (
    thread.lineage.sideChat === true ||
    thread.lineage.parentThreadId !== null ||
    thread.delegatedFrom !== null
  );
}

function parentKeyForThread(thread: EnvironmentThreadShell): string | null {
  if (thread.lineage.parentThreadId !== null) {
    return scopedThreadKey(scopeThreadRef(thread.environmentId, thread.lineage.parentThreadId));
  }
  if (thread.delegatedFrom != null) {
    return scopedThreadKey(thread.delegatedFrom);
  }
  return null;
}

function extractSpaceOpenPrs(threads: ReadonlyArray<EnvironmentThreadShell>): SpaceOpenPr[] {
  const byKey = new Map<string, SpaceOpenPr>();

  for (const thread of threads) {
    const ref = scopeThreadRef(thread.environmentId, thread.id);
    const links = visibleThreadPullRequests(thread.pullRequests);
    for (const link of links) {
      const summary = threadPullRequestLinkToSummary(link, thread.projectId);
      const state = summary?.state ?? "open";
      if (state !== "open") continue;
      const key = `${link.repository.toLowerCase()}#${link.number}`;
      const existing = byKey.get(key);
      const updatedAt = summary?.updatedAt ?? thread.updatedAt;
      if (!existing || compareDescIso(existing.updatedAt, updatedAt) > 0) {
        byKey.set(key, {
          key,
          number: link.number,
          title: summary?.title || `PR #${link.number}`,
          url: link.url,
          repository: link.repository,
          state,
          ...(summary?.isDraft !== undefined ? { isDraft: summary.isDraft } : {}),
          ...(summary?.checksState !== undefined ? { checksState: summary.checksState } : {}),
          ...(summary?.reviewDecision !== undefined
            ? { reviewDecision: summary.reviewDecision }
            : {}),
          headBranch: summary?.headBranch ?? thread.branch,
          updatedAt,
          threadRef: ref,
          threadTitle: thread.title,
        });
      }
    }

    const fallbackPr = thread.linkedPullRequest ?? thread.branchPullRequest;
    if (fallbackPr) {
      const key = `${fallbackPr.repository.toLowerCase()}#${fallbackPr.number}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          number: fallbackPr.number,
          title: `PR #${fallbackPr.number}`,
          url: fallbackPr.url,
          repository: fallbackPr.repository,
          state: "open",
          headBranch: thread.branch,
          updatedAt: thread.updatedAt,
          threadRef: ref,
          threadTitle: thread.title,
        });
      }
    }
  }

  return [...byKey.values()].sort((a, b) => compareDescIso(a.updatedAt, b.updatedAt));
}

function pickLeadThread(
  spaceKey: string,
  allThreads: ReadonlyArray<EnvironmentThreadShell>,
  rootThreads: ReadonlyArray<EnvironmentThreadShell>,
  leadOverrideBySpaceKey: Readonly<Record<string, string>>,
): EnvironmentThreadShell | null {
  if (allThreads.length === 0) return null;

  // 1. Explicit non-archived user override if it still exists (survives rollover when archived/deleted)
  const overrideKey = leadOverrideBySpaceKey[spaceKey];
  if (overrideKey) {
    const match = allThreads.find(
      (thread) => scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)) === overrideKey,
    );
    if (match) return match;
  }

  const candidates = rootThreads.length > 0 ? rootThreads : allThreads;

  // 2. Most recently updated pinned root thread
  const pinned = candidates
    .filter((thread) => thread.pinnedAt !== null)
    .sort((a, b) => compareDescIso(a.updatedAt, b.updatedAt));
  if (pinned[0]) return pinned[0];

  // 3. Currently running root thread
  const running = candidates
    .filter(isThreadActiveRuntime)
    .sort((a, b) => compareDescIso(a.updatedAt, b.updatedAt));
  if (running[0]) return running[0];

  // 4. Most recently updated root thread
  const sorted = [...candidates].sort((a, b) => compareDescIso(a.updatedAt, b.updatedAt));
  return sorted[0] ?? null;
}

export interface GlasshouseWorkspaceModel {
  readonly spaces: ReadonlyArray<GlasshouseSpace>;
  readonly spaceByKey: ReadonlyMap<string, GlasshouseSpace>;
  readonly spaceByThreadKey: ReadonlyMap<string, GlasshouseSpace>;
  readonly runningSpaces: ReadonlyArray<GlasshouseSpace>;
  readonly needsYou: ReadonlyArray<NeedsYouItem>;
  readonly needsYouBySpaceKey: ReadonlyMap<string, ReadonlyArray<NeedsYouItem>>;
  readonly recentThreads: ReadonlyArray<{
    readonly thread: EnvironmentThreadShell;
    readonly threadKey: string;
    readonly threadRef: ScopedThreadRef;
    readonly spaceKey: string;
    readonly spaceTitle: string;
  }>;
  readonly totalActiveRuns: number;
}

export function buildGlasshouseWorkspaceModel(input: {
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly dismissedByThreadKey: Readonly<Record<string, DismissedRecord>>;
  readonly leadOverrideBySpaceKey: Readonly<Record<string, string>>;
  readonly nowMs?: number;
}): GlasshouseWorkspaceModel {
  const nowMs = input.nowMs ?? Date.now();
  const activeProjects = input.projects.filter((project) => project.archivedAt == null);
  const liveThreads = input.threads.filter(isThreadLiveVisible);

  const projectByKey = new Map<string, EnvironmentProject>();
  for (const project of activeProjects) {
    const key = scopedProjectKey(scopeProjectRef(project.environmentId, project.id));
    projectByKey.set(key, project);
  }

  // Group threads by project key, also pulling delegated child threads into their parent's space if needed.
  const threadByKey = new Map<string, EnvironmentThreadShell>();
  for (const thread of liveThreads) {
    threadByKey.set(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)), thread);
  }

  const threadsBySpaceKey = new Map<string, EnvironmentThreadShell[]>();
  for (const project of activeProjects) {
    const key = scopedProjectKey(scopeProjectRef(project.environmentId, project.id));
    threadsBySpaceKey.set(key, []);
  }

  for (const thread of liveThreads) {
    let spaceKey = scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId));
    if (!threadsBySpaceKey.has(spaceKey)) {
      // Check if parent thread belongs to a known active project space
      const parentKey = parentKeyForThread(thread);
      const parentThread = parentKey ? threadByKey.get(parentKey) : undefined;
      if (parentThread) {
        const parentSpaceKey = scopedProjectKey(
          scopeProjectRef(parentThread.environmentId, parentThread.projectId),
        );
        if (threadsBySpaceKey.has(parentSpaceKey)) {
          spaceKey = parentSpaceKey;
        }
      }
    }
    const list = threadsBySpaceKey.get(spaceKey);
    if (list) {
      list.push(thread);
    }
  }

  // Build Needs-you list across all live threads
  const needsYou: NeedsYouItem[] = [];
  const needsYouBySpaceKey = new Map<string, NeedsYouItem[]>();

  for (const thread of liveThreads) {
    const classified = classifyNeedsYou(thread, nowMs);
    if (!classified) continue;

    const ref = scopeThreadRef(thread.environmentId, thread.id);
    const tKey = scopedThreadKey(ref);
    const stamp = threadActivityStamp(thread);
    if (isDismissedCurrently(input.dismissedByThreadKey[tKey], stamp, nowMs)) {
      continue;
    }

    const pKey = scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId));
    const project = projectByKey.get(pKey);
    const item: NeedsYouItem = {
      threadKey: tKey,
      threadRef: ref,
      thread,
      spaceKey: pKey,
      spaceTitle: project?.title ?? "Workspace",
      kind: classified.kind,
      priority: classified.priority,
      activityStamp: stamp,
      updatedAt: thread.updatedAt,
      summary: classified.summary,
    };
    needsYou.push(item);
    const spaceList = needsYouBySpaceKey.get(pKey) ?? [];
    spaceList.push(item);
    needsYouBySpaceKey.set(pKey, spaceList);
  }

  needsYou.sort((a, b) => a.priority - b.priority || compareDescIso(a.updatedAt, b.updatedAt));
  for (const list of needsYouBySpaceKey.values()) {
    list.sort((a, b) => a.priority - b.priority || compareDescIso(a.updatedAt, b.updatedAt));
  }

  // Build Spaces
  const spaces: GlasshouseSpace[] = [];
  const spaceByKey = new Map<string, GlasshouseSpace>();
  const spaceByThreadKey = new Map<string, GlasshouseSpace>();
  const leadThreadKeys = new Set<string>();

  for (const project of activeProjects) {
    const projectRef = scopeProjectRef(project.environmentId, project.id);
    const key = scopedProjectKey(projectRef);
    const spaceThreads = (threadsBySpaceKey.get(key) ?? []).sort((a, b) =>
      compareDescIso(a.updatedAt, b.updatedAt),
    );
    const rootThreads: EnvironmentThreadShell[] = [];
    const childThreadsByParentKey = new Map<string, EnvironmentThreadShell[]>();

    for (const thread of spaceThreads) {
      const parentKey = parentKeyForThread(thread);
      if (isChildThread(thread) && parentKey && threadByKey.has(parentKey)) {
        const list = childThreadsByParentKey.get(parentKey) ?? [];
        list.push(thread);
        childThreadsByParentKey.set(parentKey, list);
      } else {
        rootThreads.push(thread);
      }
    }

    const leadThread = pickLeadThread(key, spaceThreads, rootThreads, input.leadOverrideBySpaceKey);
    const leadThreadKey = leadThread
      ? scopedThreadKey(scopeThreadRef(leadThread.environmentId, leadThread.id))
      : null;
    if (leadThreadKey) {
      leadThreadKeys.add(leadThreadKey);
    }

    const runningThreads = spaceThreads.filter(isThreadActiveRuntime);
    const openPrs = extractSpaceOpenPrs(spaceThreads);
    const latestActivityAt = spaceThreads[0]?.updatedAt ?? project.updatedAt;

    const space: GlasshouseSpace = {
      key,
      project,
      projectRef,
      environmentId: project.environmentId,
      projectId: project.id,
      title: project.title,
      workspaceRoot: project.workspaceRoot,
      threads: spaceThreads,
      rootThreads,
      childThreadsByParentKey,
      leadThread,
      leadThreadKey,
      runningThreads,
      runningCount: runningThreads.length,
      needsYouCount: needsYouBySpaceKey.get(key)?.length ?? 0,
      openPrs,
      latestActivityAt,
      isRunning: runningThreads.length > 0,
    };
    spaces.push(space);
    spaceByKey.set(key, space);
    for (const thread of spaceThreads) {
      spaceByThreadKey.set(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)), space);
    }
  }

  // Sort Spaces: pinned projects first, then running, then needs-you, then latest activity
  spaces.sort((a, b) => {
    const aPinned = a.project.pinnedAt ? 1 : 0;
    const bPinned = b.project.pinnedAt ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
    if (a.needsYouCount > 0 !== b.needsYouCount > 0) return a.needsYouCount > 0 ? -1 : 1;
    return compareDescIso(a.latestActivityAt, b.latestActivityAt);
  });

  const runningSpaces = spaces.filter((space) => space.isRunning);

  // De-duplicated Recents: recent non-archived threads that are NOT already a Space's lead thread
  const recentThreads = liveThreads
    .filter((thread) => {
      const tKey = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
      return !leadThreadKeys.has(tKey) && !thread.lineage.sideChat;
    })
    .sort((a, b) => compareDescIso(a.updatedAt, b.updatedAt))
    .slice(0, 12)
    .map((thread) => {
      const threadRef = scopeThreadRef(thread.environmentId, thread.id);
      const tKey = scopedThreadKey(threadRef);
      const pKey = scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId));
      const project = projectByKey.get(pKey);
      return {
        thread,
        threadKey: tKey,
        threadRef,
        spaceKey: pKey,
        spaceTitle: project?.title ?? "Workspace",
      };
    });

  const totalActiveRuns = liveThreads.filter(isThreadActiveRuntime).length;

  return {
    spaces,
    spaceByKey,
    spaceByThreadKey,
    runningSpaces,
    needsYou,
    needsYouBySpaceKey,
    recentThreads,
    totalActiveRuns,
  };
}

export function formatRelativeTime(
  isoString: string | null | undefined,
  nowMs = Date.now(),
): string {
  if (!isoString) return "";
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function timeOfDayGreeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function shortPath(workspaceRoot: string): string {
  const trimmed = workspaceRoot.replace(/\/+$/, "");
  const parts = trimmed.split("/").filter(Boolean);
  if (parts.length <= 2) return trimmed;
  return `…/${parts.slice(-2).join("/")}`;
}
