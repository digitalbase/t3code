import {
  AuthOrchestrationOperateScope,
  DEFAULT_MODEL,
  DEFAULT_MODEL_BY_PROVIDER,
  type ChatAttachment,
  type EnvironmentId,
  type ModelSelection,
  type ProviderApprovalDecision,
  type RuntimeRequestId,
  type ScopedProjectRef,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { createModelSelection } from "@t3tools/shared/model";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useNavigate } from "@tanstack/react-router";

import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useThreadActions } from "../hooks/useThreadActions";
import { m } from "../i18n/messages";
import { newMessageId, newThreadId } from "../lib/utils";
import { readEnvironmentProviders } from "../state/environments";
import { readEnvironmentScope } from "../state/session";
import { threadEnvironment } from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import { buildThreadRouteParams } from "../threadRoutes";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "../types";
import { toastManager } from "../components/ui/toast";
import { type GlasshouseSpace, type NeedsYouItem } from "./model";
import { type DismissReason, type GlasshousePulseTab, useGlasshouseStore } from "./store";

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function resolveModelSelectionForSpace(space: GlasshouseSpace): ModelSelection | null {
  if (space.project.defaultModelSelection) {
    return space.project.defaultModelSelection;
  }
  if (space.leadThread?.modelSelection) {
    return space.leadThread.modelSelection;
  }
  const providers = readEnvironmentProviders(space.environmentId);
  if (providers && providers.length > 0) {
    const ready =
      providers.find((entry) => entry.status === "ready" && entry.enabled !== false) ??
      providers.find((entry) => entry.enabled !== false) ??
      providers[0];
    if (ready) {
      const model =
        ready.models.find((item) => item.isDefault)?.slug ??
        ready.models[0]?.slug ??
        DEFAULT_MODEL_BY_PROVIDER[ready.driver] ??
        DEFAULT_MODEL;
      return createModelSelection(ready.instanceId, model);
    }
  }
  return null;
}

function deriveTitleFromPrompt(text: string, fallback = "New thread"): string {
  const firstLine = text.trim().split(/\r?\n/)[0]?.replace(/\s+/g, " ").trim();
  if (!firstLine) return fallback;
  return firstLine.length > 72 ? `${firstLine.slice(0, 69).trimEnd()}…` : firstLine;
}

export function useGlasshouseActions() {
  const navigate = useNavigate();
  const threadActions = useThreadActions();
  const handleNewThread = useNewThreadHandler();

  const respondToApprovalCmd = useAtomCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const respondToUserInputCmd = useAtomCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const dismissUserInputCmd = useAtomCommand(threadEnvironment.dismissUserInput, {
    reportFailure: false,
  });
  const startTurnCmd = useAtomCommand(threadEnvironment.startTurn, {
    reportFailure: false,
  });
  const settleCmd = useAtomCommand(threadEnvironment.settle, {
    reportFailure: false,
  });
  const snoozeCmd = useAtomCommand(threadEnvironment.snooze, {
    reportFailure: false,
  });

  const setSurface = useGlasshouseStore((s) => s.setSurface);
  const dismissCard = useGlasshouseStore((s) => s.dismissCard);
  const undismissCard = useGlasshouseStore((s) => s.undismissCard);
  const markSentRecently = useGlasshouseStore((s) => s.markSentRecently);
  const setLeadOverride = useGlasshouseStore((s) => s.setLeadOverride);

  const navigateHome = () => {
    setSurface({ kind: "home" });
    void navigate({ to: "/" });
  };

  const navigateSpaces = () => {
    setSurface({ kind: "spaces" });
    void navigate({ to: "/" });
  };

  const navigateSpace = (spaceKey: string) => {
    setSurface({ kind: "space", spaceKey });
    void navigate({ to: "/" });
  };

  const navigatePulse = (tab: GlasshousePulseTab = "machines") => {
    setSurface({ kind: "pulse", tab });
    void navigate({ to: "/" });
  };

  const openThread = (ref: ScopedThreadRef) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(ref),
    });
  };

  const openSpaceLead = (space: GlasshouseSpace) => {
    if (space.leadThread) {
      openThread(scopeThreadRef(space.leadThread.environmentId, space.leadThread.id));
    } else {
      navigateSpace(space.key);
    }
  };

  const openNewThreadDraft = (projectRef: ScopedProjectRef) => {
    return handleNewThread(projectRef);
  };

  const approveRequest = async (
    ref: ScopedThreadRef,
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
    feedback?: string,
  ): Promise<boolean> => {
    if (!readEnvironmentScope(ref.environmentId, AuthOrchestrationOperateScope)) {
      toastManager.add({
        type: "error",
        title: "Read-only session",
        description: "This environment does not grant permission to approve requests.",
      });
      return false;
    }
    const result = await respondToApprovalCmd({
      environmentId: ref.environmentId,
      input: {
        threadId: ref.threadId,
        requestId,
        decision,
        ...(feedback?.trim() ? { feedback: feedback.trim() } : {}),
      },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const err = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: "Approval failed",
        description: thrownErrorMessage(err, m) ?? "Could not send approval decision.",
      });
      return false;
    }
    markSentRecently(
      scopedThreadKey(ref),
      decision === "decline" || decision === "cancel" ? "Declined" : "Approved",
    );
    return true;
  };

  const answerUserInput = async (
    ref: ScopedThreadRef,
    requestId: RuntimeRequestId,
    answers: Record<string, unknown>,
  ): Promise<boolean> => {
    if (!readEnvironmentScope(ref.environmentId, AuthOrchestrationOperateScope)) {
      toastManager.add({
        type: "error",
        title: "Read-only session",
        description: "This environment does not grant permission to answer questions.",
      });
      return false;
    }
    const result = await respondToUserInputCmd({
      environmentId: ref.environmentId,
      input: {
        threadId: ref.threadId,
        requestId,
        answers,
      },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const err = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: "Could not send answer",
        description: thrownErrorMessage(err, m) ?? "Failed to submit user input.",
      });
      return false;
    }
    markSentRecently(scopedThreadKey(ref), "Answered");
    return true;
  };

  const dismissUserInput = async (
    ref: ScopedThreadRef,
    requestId: RuntimeRequestId,
  ): Promise<boolean> => {
    const result = await dismissUserInputCmd({
      environmentId: ref.environmentId,
      input: { threadId: ref.threadId, requestId },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const err = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: "Could not dismiss question",
        description: thrownErrorMessage(err, m) ?? "Failed to dismiss the question.",
      });
      return false;
    }
    markSentRecently(scopedThreadKey(ref), "Dismissed");
    return true;
  };

  const sendReplyToThread = async (
    thread: EnvironmentThreadShell,
    text: string,
    attachments: ReadonlyArray<ChatAttachment> = [],
  ): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return false;
    if (!readEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope)) {
      toastManager.add({
        type: "error",
        title: "Read-only session",
        description: "Cannot send messages to this environment.",
      });
      return false;
    }
    const nowIso = new Date().toISOString();
    const result = await startTurnCmd({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: trimmed,
          attachments,
        },
        modelSelection: thread.modelSelection,
        runtimeMode: thread.runtimeMode ?? DEFAULT_RUNTIME_MODE,
        interactionMode: thread.interactionMode ?? DEFAULT_INTERACTION_MODE,
        dispatchMode: "auto",
        createdAt: nowIso,
      },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const err = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: "Failed to send message",
        description: thrownErrorMessage(err, m) ?? "Could not start turn.",
      });
      return false;
    }
    const ref = scopeThreadRef(thread.environmentId, thread.id);
    markSentRecently(scopedThreadKey(ref), "Sent");
    return true;
  };

  const startNewThreadInSpace = async (
    space: GlasshouseSpace,
    text: string,
    attachments: ReadonlyArray<ChatAttachment> = [],
    opts: { readonly openAfterSend?: boolean; readonly makeLead?: boolean } = {},
  ): Promise<ScopedThreadRef | null> => {
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return null;
    if (!readEnvironmentScope(space.environmentId, AuthOrchestrationOperateScope)) {
      toastManager.add({
        type: "error",
        title: "Read-only session",
        description: "Cannot create threads in this environment.",
      });
      return null;
    }
    const modelSelection = resolveModelSelectionForSpace(space);
    if (!modelSelection) {
      toastManager.add({
        type: "warning",
        title: "No provider configured",
        description: "Configure a model provider in Settings before starting a thread.",
      });
      return null;
    }

    const threadId = newThreadId();
    const nowIso = new Date().toISOString();
    const title = deriveTitleFromPrompt(trimmed, `${space.title} thread`);

    const result = await startTurnCmd({
      environmentId: space.environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: trimmed,
          attachments,
        },
        modelSelection,
        titleSeed: title,
        runtimeMode: DEFAULT_RUNTIME_MODE,
        interactionMode: DEFAULT_INTERACTION_MODE,
        dispatchMode: "start",
        bootstrap: {
          createThread: {
            projectId: space.projectId,
            title,
            modelSelection,
            runtimeMode: DEFAULT_RUNTIME_MODE,
            interactionMode: DEFAULT_INTERACTION_MODE,
            branch: space.leadThread?.branch ?? null,
            worktreePath: null,
            createdAt: nowIso,
          },
        },
        createdAt: nowIso,
      },
    });

    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const err = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: "Could not start thread",
        description: thrownErrorMessage(err, m) ?? "Failed to create thread.",
      });
      return null;
    }

    const ref = scopeThreadRef(space.environmentId, threadId);
    const key = scopedThreadKey(ref);
    markSentRecently(key, "Started");
    if (opts.makeLead) {
      setLeadOverride(space.key, key);
    }
    if (opts.openAfterSend) {
      openThread(ref);
    }
    return ref;
  };

  const dismissNeedsYou = async (
    item: NeedsYouItem,
    reason: DismissReason,
    note?: string,
  ): Promise<void> => {
    const trimmedNote = note?.trim() || undefined;
    const snoozedUntil = reason === "snooze" ? Date.now() + TWO_HOURS_MS : undefined;

    dismissCard(item.threadKey, {
      reason,
      ...(trimmedNote ? { note: trimmedNote } : {}),
      activityStamp: item.activityStamp,
      ...(snoozedUntil !== undefined ? { snoozedUntil } : {}),
    });

    const canOperate = readEnvironmentScope(
      item.threadRef.environmentId,
      AuthOrchestrationOperateScope,
    );

    if (canOperate) {
      if (reason === "done" || reason === "handled") {
        void settleCmd({
          environmentId: item.threadRef.environmentId,
          input: { threadId: item.threadRef.threadId },
        });
      } else if (reason === "snooze" && snoozedUntil !== undefined) {
        void snoozeCmd({
          environmentId: item.threadRef.environmentId,
          input: {
            threadId: item.threadRef.threadId,
            snoozedUntil: new Date(snoozedUntil).toISOString(),
          },
        });
      }
    }

    const reasonLabel: Record<DismissReason, string> = {
      done: "Marked done",
      handled: "Handled elsewhere",
      snooze: "Snoozed for 2 hours",
      not_now: "Hidden for now",
    };

    toastManager.add({
      type: "info",
      title: reasonLabel[reason],
      description: trimmedNote ? `${item.thread.title} — ${trimmedNote}` : item.thread.title,
      actionProps: {
        children: "Undo",
        onClick: () => {
          undismissCard(item.threadKey);
        },
      },
    });
  };

  const archiveThread = (ref: ScopedThreadRef) => threadActions.archiveThread(ref);
  const unarchiveThread = (ref: ScopedThreadRef) => threadActions.unarchiveThread(ref);
  const deleteThread = (ref: ScopedThreadRef) => threadActions.deleteThread(ref);

  const canOperateOnEnvironment = (environmentId: EnvironmentId) =>
    readEnvironmentScope(environmentId, AuthOrchestrationOperateScope);

  return {
    navigateHome,
    navigateSpaces,
    navigateSpace,
    navigatePulse,
    openThread,
    openSpaceLead,
    openNewThreadDraft,
    approveRequest,
    answerUserInput,
    dismissUserInput,
    sendReplyToThread,
    startNewThreadInSpace,
    dismissNeedsYou,
    archiveThread,
    unarchiveThread,
    deleteThread,
    setLeadOverride,
    canOperateOnEnvironment,
  };
}
