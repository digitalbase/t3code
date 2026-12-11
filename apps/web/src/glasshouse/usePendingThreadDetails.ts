import { useAtomValue } from "@effect/atom-react";
import type {
  PendingThreadRequests,
  ThreadPendingApproval,
  ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import type { ScopedThreadRef } from "@t3tools/contracts";
import * as Option from "effect/Option";

import {
  childThreadApprovalsAtom,
  environmentThreadDetails,
  useEnvironmentThread,
} from "../state/threads";

export interface LiveThreadDecisionDetails {
  readonly loading: boolean;
  readonly approvals: ReadonlyArray<ThreadPendingApproval>;
  readonly childApprovals: ReadonlyArray<{
    readonly threadRef: ScopedThreadRef;
    readonly threadTitle: string;
    readonly approval: ThreadPendingApproval;
  }>;
  readonly userInputs: ReadonlyArray<ThreadPendingUserInput>;
  readonly latestAssistantExcerpt: string | null;
  readonly latestPlanMarkdown: string | null;
  readonly latestError: string | null;
}

const EMPTY_PENDING: PendingThreadRequests = { approvals: [], userInputs: [] };

/**
 * Subscribes to the live detail stream + pending request atoms for a single Needs-you thread.
 * Mounting this inside each DecisionCard keeps subscriptions bounded strictly to visible cards.
 */
export function useLiveThreadDecisionDetails(ref: ScopedThreadRef): LiveThreadDecisionDetails {
  const detailState = useEnvironmentThread(ref.environmentId, ref.threadId);
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref)) ?? EMPTY_PENDING;
  const childApprovalsRaw = useAtomValue(childThreadApprovalsAtom(ref));

  const projection = Option.getOrNull(detailState.data);
  let latestAssistantExcerpt: string | null = null;
  let latestPlanMarkdown: string | null = null;

  if (projection) {
    // Walk projected turn items backwards to extract the latest assistant text or proposed plan.
    for (let i = projection.visibleTurnItems.length - 1; i >= 0; i -= 1) {
      const turnItem = projection.visibleTurnItems[i]!.item;
      if (latestPlanMarkdown === null && turnItem.type === "proposed_plan") {
        const body = turnItem.markdown.trim();
        if (body) latestPlanMarkdown = body;
      }
      if (latestAssistantExcerpt === null && turnItem.type === "assistant_message") {
        const text = turnItem.text.trim();
        if (text) latestAssistantExcerpt = text;
      }
      if (latestAssistantExcerpt !== null && latestPlanMarkdown !== null) break;
    }
  }

  const childApprovals = childApprovalsRaw.map((entry) => ({
    threadRef: entry.thread,
    threadTitle: entry.title,
    approval: entry.approval,
  }));

  return {
    loading:
      (detailState.status === "empty" || detailState.status === "synchronizing") &&
      projection === null,
    approvals: pending.approvals,
    childApprovals,
    userInputs: pending.userInputs,
    latestAssistantExcerpt,
    latestPlanMarkdown,
    latestError: Option.getOrNull(detailState.error),
  };
}
