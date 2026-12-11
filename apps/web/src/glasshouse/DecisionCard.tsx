import type { ProviderApprovalDecision, ScopedThreadRef } from "@t3tools/contracts";
import type {
  ThreadPendingApproval,
  ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CornerDownLeftIcon,
  FileTextIcon,
  GitBranchIcon,
  HelpCircleIcon,
  Loader2Icon,
  MessageSquareIcon,
  ShieldAlertIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "../lib/utils";
import { useGlasshouseActions } from "./actions";
import { formatRelativeTime, type NeedsYouItem, type NeedsYouKind } from "./model";
import { type DismissReason, useGlasshouseStore } from "./store";
import { useLiveThreadDecisionDetails } from "./usePendingThreadDetails";

const DISMISS_REASONS: ReadonlyArray<{
  readonly value: DismissReason;
  readonly label: string;
  readonly hint: string;
}> = [
  { value: "done", label: "Done", hint: "Settle thread & clear from queue" },
  { value: "handled", label: "Handled elsewhere", hint: "Took care of it outside T3" },
  { value: "snooze", label: "Snooze 2 hours", hint: "Bring it back later" },
  { value: "not_now", label: "Not now", hint: "Hide until new activity arrives" },
];

function kindBadgeMeta(kind: NeedsYouKind): {
  readonly label: string;
  readonly bg: string;
  readonly fg: string;
} {
  switch (kind) {
    case "approval":
      return {
        label: "Approval",
        bg: "bg-[var(--gh-amber-soft)]",
        fg: "text-[var(--gh-amber)]",
      };
    case "question":
      return {
        label: "Question",
        bg: "bg-[var(--gh-blue-soft)]",
        fg: "text-[var(--gh-blue)]",
      };
    case "plan":
      return {
        label: "Plan review",
        bg: "bg-[var(--gh-accent-soft)]",
        fg: "text-[var(--gh-accent)]",
      };
    case "failed":
      return {
        label: "Needs attention",
        bg: "bg-[var(--gh-red-soft)]",
        fg: "text-[var(--gh-red)]",
      };
    case "reply":
      return {
        label: "Ready",
        bg: "bg-[var(--gh-green-soft)]",
        fg: "text-[var(--gh-green)]",
      };
  }
}

function defaultApprovalButtons(approval: ThreadPendingApproval): ReadonlyArray<{
  readonly decision: ProviderApprovalDecision;
  readonly label: string;
  readonly primary?: boolean;
  readonly danger?: boolean;
}> {
  if (approval.options && approval.options.length > 0) {
    return approval.options.map((opt, idx) => ({
      decision: opt.decision,
      label: opt.label,
      primary: idx === 0 && opt.decision !== "decline" && opt.decision !== "cancel",
      danger: opt.decision === "decline" || opt.decision === "cancel",
    }));
  }
  return [
    { decision: "accept", label: "Allow once", primary: true },
    { decision: "acceptForSession", label: "Allow session" },
    { decision: "decline", label: "Decline", danger: true },
  ];
}

function InlineApprovalBlock({
  targetRef,
  approval,
  subagentLabel,
  onDecide,
}: {
  readonly targetRef: ScopedThreadRef;
  readonly approval: ThreadPendingApproval;
  readonly subagentLabel?: string;
  readonly onDecide: (
    ref: ScopedThreadRef,
    requestId: ThreadPendingApproval["requestId"],
    decision: ProviderApprovalDecision,
    feedback?: string,
  ) => Promise<boolean>;
}) {
  const [busyDecision, setBusyDecision] = useState<ProviderApprovalDecision | null>(null);
  const [feedback, setFeedback] = useState("");
  const [showFeedback, setShowFeedback] = useState(false);

  const buttons = defaultApprovalButtons(approval);
  const isLive = approval.responseCapability === "live";

  const handleClick = async (decision: ProviderApprovalDecision) => {
    setBusyDecision(decision);
    try {
      await onDecide(targetRef, approval.requestId, decision, feedback || undefined);
    } finally {
      setBusyDecision(null);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--gh-ink)]">
          {approval.requestKind === "command" ? (
            <TerminalIcon className="h-3.5 w-3.5 text-[var(--gh-amber)]" />
          ) : (
            <ShieldAlertIcon className="h-3.5 w-3.5 text-[var(--gh-amber)]" />
          )}
          <span className="capitalize">{approval.requestKind.replace("-", " ")} request</span>
          {subagentLabel && (
            <span className="rounded bg-[var(--gh-hover)] px-1.5 py-0.5 text-[10px] text-[var(--gh-ink-muted)]">
              from {subagentLabel}
            </span>
          )}
        </div>
        {approval.appName && (
          <span className="text-[11px] text-[var(--gh-ink-muted)]">{approval.appName}</span>
        )}
      </div>

      {approval.detail && (
        <pre className="mb-2 max-h-36 overflow-auto gh-scroll whitespace-pre-wrap break-words rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface)] px-2.5 py-2 font-mono text-[11.5px] leading-relaxed text-[var(--gh-ink)]">
          {approval.detail}
        </pre>
      )}

      {approval.reason && (
        <p className="mb-2.5 text-xs leading-relaxed text-[var(--gh-ink-secondary)]">
          {approval.reason}
        </p>
      )}

      {showFeedback && (
        <input
          type="text"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Optional note for the agent…"
          className="mb-2.5 w-full rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface)] px-2.5 py-1.5 text-xs text-[var(--gh-ink)] placeholder:text-[var(--gh-ink-faint)] focus:border-[var(--gh-accent)] focus:outline-none"
        />
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {isLive ? (
          buttons.map((btn) => (
            <button
              key={btn.decision}
              type="button"
              disabled={busyDecision !== null}
              onClick={() => void handleClick(btn.decision)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50",
                btn.primary
                  ? "bg-[var(--gh-ink)] text-[var(--gh-canvas)] hover:opacity-90"
                  : btn.danger
                    ? "border border-[var(--gh-border)] bg-[var(--gh-surface)] text-[var(--gh-red)] hover:bg-[var(--gh-red-soft)]"
                    : "border border-[var(--gh-border)] bg-[var(--gh-surface)] text-[var(--gh-ink)] hover:bg-[var(--gh-hover-soft)]",
              )}
            >
              {busyDecision === btn.decision && <Loader2Icon className="h-3 w-3 animate-spin" />}
              {btn.label}
            </button>
          ))
        ) : (
          <span className="text-xs text-[var(--gh-ink-muted)]">
            Open the thread to resume this request.
          </span>
        )}

        {isLive && approval.supportsFeedback && !showFeedback && (
          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className="ml-auto text-[11px] text-[var(--gh-ink-muted)] hover:text-[var(--gh-ink)]"
          >
            + Add note
          </button>
        )}
      </div>
    </div>
  );
}

function InlineUserInputBlock({
  targetRef,
  userInput,
  onSubmit,
  onDismiss,
}: {
  readonly targetRef: ScopedThreadRef;
  readonly userInput: ThreadPendingUserInput;
  readonly onSubmit: (
    ref: ScopedThreadRef,
    requestId: ThreadPendingUserInput["requestId"],
    answers: Record<string, unknown>,
  ) => Promise<boolean>;
  readonly onDismiss: (
    ref: ScopedThreadRef,
    requestId: ThreadPendingUserInput["requestId"],
  ) => Promise<boolean>;
}) {
  const [selectedByQ, setSelectedByQ] = useState<Record<string, string[]>>({});
  const [customByQ, setCustomByQ] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const isLive = userInput.responseCapability !== "not_resumable";

  const toggleOption = (qId: string, label: string, multiSelect: boolean) => {
    setSelectedByQ((prev) => {
      const current = prev[qId] ?? [];
      if (multiSelect) {
        const next = current.includes(label)
          ? current.filter((item) => item !== label)
          : [...current, label];
        return { ...prev, [qId]: next };
      }
      return { ...prev, [qId]: current[0] === label ? [] : [label] };
    });
  };

  const hasAnyAnswer = userInput.questions.some((q) => {
    const picked = selectedByQ[q.id] ?? [];
    const custom = (customByQ[q.id] ?? "").trim();
    return picked.length > 0 || custom.length > 0;
  });

  const handleSubmit = async () => {
    if (!isLive || !hasAnyAnswer || submitting) return;
    setSubmitting(true);
    try {
      const answers: Record<string, unknown> = {};
      for (const q of userInput.questions) {
        const picked = selectedByQ[q.id] ?? [];
        const custom = (customByQ[q.id] ?? "").trim();
        if (q.multiSelect) {
          const merged = custom ? [...picked, custom] : picked;
          if (merged.length > 0) answers[q.id] = merged;
        } else {
          const val = custom || picked[0];
          if (val) answers[q.id] = val;
        }
      }
      await onSubmit(targetRef, userInput.requestId, answers);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] p-3">
      {userInput.questions.map((q) => {
        const picked = selectedByQ[q.id] ?? [];
        const custom = customByQ[q.id] ?? "";
        return (
          <div key={q.id} className="space-y-2">
            <div className="flex items-start gap-2">
              <HelpCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--gh-blue)]" />
              <div className="min-w-0 flex-1">
                {q.header && (
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--gh-ink-muted)]">
                    {q.header}
                  </div>
                )}
                <p className="text-[13px] font-medium leading-snug text-[var(--gh-ink)]">
                  {q.question}
                </p>
              </div>
            </div>

            {q.options && q.options.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pl-5">
                {q.options.map((opt) => {
                  const active = picked.includes(opt.label);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={!isLive || submitting}
                      onClick={() => toggleOption(q.id, opt.label, q.multiSelect)}
                      title={opt.description}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-all",
                        active
                          ? "border-[var(--gh-accent)] bg-[var(--gh-accent-soft)] font-medium text-[var(--gh-ink)]"
                          : "border-[var(--gh-border)] bg-[var(--gh-surface)] text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]",
                      )}
                    >
                      {active && <CheckIcon className="h-3 w-3 text-[var(--gh-accent)]" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {(q.allowCustomAnswer !== false || !q.options || q.options.length === 0) && (
              <div className="pl-5">
                <input
                  type="text"
                  disabled={!isLive || submitting}
                  value={custom}
                  onChange={(e) => setCustomByQ((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmit();
                    }
                  }}
                  placeholder={
                    q.options && q.options.length > 0
                      ? "Or type a custom answer…"
                      : "Type your answer…"
                  }
                  className="w-full rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface)] px-2.5 py-1.5 text-xs text-[var(--gh-ink)] placeholder:text-[var(--gh-ink-faint)] focus:border-[var(--gh-accent)] focus:outline-none"
                />
              </div>
            )}
          </div>
        );
      })}

      <div className="flex items-center justify-between gap-2 pl-5 pt-0.5">
        <div className="flex items-center gap-2">
          {isLive ? (
            <button
              type="button"
              disabled={!hasAnyAnswer || submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gh-ink)] px-3 py-1.5 text-xs font-medium text-[var(--gh-canvas)] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {submitting && <Loader2Icon className="h-3 w-3 animate-spin" />}
              Submit answer
            </button>
          ) : (
            <span className="text-xs text-[var(--gh-ink-muted)]">
              Open thread to respond to this question.
            </span>
          )}
          {userInput.dismissible && isLive && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onDismiss(targetRef, userInput.requestId)}
              className="rounded-lg px-2 py-1.5 text-xs text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
            >
              Skip
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface DecisionCardProps {
  readonly item: NeedsYouItem;
  readonly hideSpaceBadge?: boolean;
  readonly highlighted?: boolean;
}

export function DecisionCard({
  item,
  hideSpaceBadge = false,
  highlighted = false,
}: DecisionCardProps) {
  const actions = useGlasshouseActions();
  const details = useLiveThreadDecisionDetails(item.threadRef);
  const sentRecord = useGlasshouseStore((s) => s.sentRecentlyByThreadKey[item.threadKey]);

  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [dismissReason, setDismissReason] = useState<DismissReason>("done");
  const [dismissNote, setDismissNote] = useState("");
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dismissMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (highlighted && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [highlighted]);

  useEffect(() => {
    if (!dismissOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (dismissMenuRef.current && !dismissMenuRef.current.contains(event.target as Node)) {
        setDismissOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [dismissOpen]);

  const badge = kindBadgeMeta(item.kind);
  const recentSent = sentRecord ?? null;

  const handleReplySend = async () => {
    const trimmed = replyText.trim();
    if (!trimmed || sendingReply) return;
    setSendingReply(true);
    try {
      const ok = await actions.sendReplyToThread(item.thread, trimmed);
      if (ok) {
        setReplyText("");
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleReplyKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleReplySend();
    }
  };

  const handleConfirmDismiss = async (reason: DismissReason) => {
    setDismissOpen(false);
    await actions.dismissNeedsYou(item, reason, dismissNote);
    setDismissNote("");
  };

  const hasLiveInteractiveRequests =
    details.approvals.length > 0 ||
    details.childApprovals.length > 0 ||
    details.userInputs.length > 0;

  const previewText =
    item.kind === "plan" && details.latestPlanMarkdown
      ? details.latestPlanMarkdown
      : item.kind === "failed" && (details.latestError || item.thread.runtime?.lastError)
        ? (details.latestError ?? item.thread.runtime?.lastError ?? item.summary)
        : (details.latestAssistantExcerpt ??
          item.thread.source.latestVisibleMessage?.text?.trim() ??
          item.summary);

  return (
    <article
      ref={cardRef}
      data-thread-key={item.threadKey}
      className={cn(
        "gh-card overflow-visible rounded-2xl transition-all",
        highlighted && "ring-2 ring-[var(--gh-accent)]",
      )}
    >
      {/* Warm card header strip */}
      <header className="gh-card-header flex items-center justify-between gap-3 rounded-t-2xl px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-semibold",
              badge.bg,
              badge.fg,
            )}
          >
            {badge.label}
          </span>

          {!hideSpaceBadge && (
            <button
              type="button"
              onClick={() => actions.navigateSpace(item.spaceKey)}
              className="shrink-0 truncate max-w-[140px] rounded-md px-1.5 py-0.5 text-xs font-medium text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover)] hover:text-[var(--gh-ink)]"
              title={`Open ${item.spaceTitle} space`}
            >
              {item.spaceTitle}
            </button>
          )}

          {!hideSpaceBadge && <span className="text-[var(--gh-ink-faint)]">/</span>}

          <button
            type="button"
            onClick={() => actions.openThread(item.threadRef)}
            className="min-w-0 truncate text-left text-[13px] font-semibold text-[var(--gh-ink)] hover:text-[var(--gh-accent)] transition-colors"
            title={item.thread.title}
          >
            {item.thread.title}
          </button>

          {item.thread.branch && (
            <span className="hidden items-center gap-1 rounded-md bg-[var(--gh-hover-soft)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--gh-ink-muted)] md:inline-flex">
              <GitBranchIcon className="h-2.5 w-2.5" />
              <span className="max-w-[110px] truncate">{item.thread.branch}</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {recentSent ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--gh-green-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--gh-green)]">
              <CheckCircle2Icon className="h-3 w-3" />
              {recentSent.label}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] text-[var(--gh-ink-muted)]">
              <ClockIcon className="h-3 w-3 opacity-70" />
              {formatRelativeTime(item.updatedAt)}
            </span>
          )}

          {/* 4-reason Dismiss menu with optional note */}
          <div ref={dismissMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setDismissOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-[var(--gh-ink-muted)] transition-colors hover:border-[var(--gh-border)] hover:bg-[var(--gh-surface)] hover:text-[var(--gh-ink)]"
              title="Dismiss from Needs you"
            >
              <span>Dismiss</span>
              <ChevronDownIcon className="h-3 w-3 opacity-70" />
            </button>

            {dismissOpen && (
              <div className="gh-card absolute right-0 top-full z-50 mt-1.5 w-72 rounded-xl p-2.5">
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--gh-ink-muted)]">
                    Dismiss reason
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissOpen(false)}
                    className="rounded p-0.5 text-[var(--gh-ink-muted)] hover:bg-[var(--gh-hover-soft)]"
                  >
                    <XIcon className="h-3 w-3" />
                  </button>
                </div>

                <div className="space-y-1">
                  {DISMISS_REASONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setDismissReason(option.value);
                        if (!dismissNote.trim()) {
                          void handleConfirmDismiss(option.value);
                        }
                      }}
                      className={cn(
                        "flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left transition-colors",
                        dismissReason === option.value
                          ? "bg-[var(--gh-hover-soft)]"
                          : "hover:bg-[var(--gh-hover-soft)]",
                      )}
                    >
                      <span className="text-xs font-medium text-[var(--gh-ink)]">
                        {option.label}
                      </span>
                      <span className="text-[11px] text-[var(--gh-ink-muted)]">{option.hint}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-2 border-t border-[var(--gh-border)] pt-2">
                  <input
                    type="text"
                    value={dismissNote}
                    onChange={(e) => setDismissNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleConfirmDismiss(dismissReason);
                      }
                    }}
                    placeholder="Optional note (press Enter)…"
                    className="w-full rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--gh-ink)] placeholder:text-[var(--gh-ink-faint)] focus:border-[var(--gh-accent)] focus:outline-none"
                  />
                  {dismissNote.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleConfirmDismiss(dismissReason)}
                      className="mt-1.5 w-full rounded-lg bg-[var(--gh-ink)] py-1.5 text-xs font-medium text-[var(--gh-canvas)] hover:opacity-90"
                    >
                      Dismiss as {DISMISS_REASONS.find((r) => r.value === dismissReason)?.label}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => actions.openThread(item.threadRef)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-surface)] hover:text-[var(--gh-ink)]"
            title="Open full thread"
          >
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Card Body */}
      <div className="space-y-3 px-4 py-3.5">
        {/* Live Approvals */}
        {details.approvals.map((approval) => (
          <InlineApprovalBlock
            key={approval.requestId}
            targetRef={item.threadRef}
            approval={approval}
            onDecide={actions.approveRequest}
          />
        ))}

        {/* Live Delegated Subagent Approvals */}
        {details.childApprovals.map((child) => (
          <InlineApprovalBlock
            key={`${child.threadRef.threadId}:${child.approval.requestId}`}
            targetRef={child.threadRef}
            approval={child.approval}
            subagentLabel={child.threadTitle}
            onDecide={actions.approveRequest}
          />
        ))}

        {/* Live User Input Questions */}
        {details.userInputs.map((userInput) => (
          <InlineUserInputBlock
            key={userInput.requestId}
            targetRef={item.threadRef}
            userInput={userInput}
            onSubmit={actions.answerUserInput}
            onDismiss={actions.dismissUserInput}
          />
        ))}

        {/* Context / latest assistant excerpt / plan / error */}
        {!hasLiveInteractiveRequests && (
          <div className="space-y-1.5">
            {details.loading && (item.kind === "approval" || item.kind === "question") ? (
              <div className="flex items-center gap-2 py-1 text-xs text-[var(--gh-ink-muted)]">
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                <span>Loading request details…</span>
              </div>
            ) : (
              <div
                className={cn(
                  "rounded-xl px-3 py-2.5 text-[13px] leading-relaxed",
                  item.kind === "failed"
                    ? "border border-[var(--gh-red)]/25 bg-[var(--gh-red-soft)] text-[var(--gh-red)]"
                    : "bg-[var(--gh-surface-subtle)] text-[var(--gh-ink-secondary)]",
                )}
              >
                <div className="flex items-start gap-2">
                  {item.kind === "failed" ? (
                    <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : item.kind === "plan" ? (
                    <FileTextIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gh-accent)]" />
                  ) : (
                    <MessageSquareIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--gh-ink-muted)]" />
                  )}
                  <p className="line-clamp-5 whitespace-pre-wrap break-words">{previewText}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Inline Reply Footer */}
        <div className="flex items-center gap-2 pt-0.5">
          <input
            type="text"
            value={replyText}
            disabled={sendingReply}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={handleReplyKeyDown}
            placeholder="Reply inline without opening the thread…"
            className="flex-1 rounded-xl border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] px-3 py-1.5 text-xs text-[var(--gh-ink)] placeholder:text-[var(--gh-ink-faint)] transition-colors focus:border-[var(--gh-accent)] focus:bg-[var(--gh-surface)] focus:outline-none"
          />
          <button
            type="button"
            disabled={!replyText.trim() || sendingReply}
            onClick={() => void handleReplySend()}
            className={cn(
              "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors",
              replyText.trim() && !sendingReply
                ? "bg-[var(--gh-ink)] text-[var(--gh-canvas)] hover:opacity-90"
                : "bg-[var(--gh-hover-soft)] text-[var(--gh-ink-faint)] cursor-not-allowed",
            )}
          >
            {sendingReply ? (
              <Loader2Icon className="h-3 w-3 animate-spin" />
            ) : (
              <CornerDownLeftIcon className="h-3 w-3" />
            )}
            <span>Reply</span>
          </button>
        </div>
      </div>
    </article>
  );
}
