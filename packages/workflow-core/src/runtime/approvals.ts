/**
 * Approval rules: who can decide a Request approval, and when the
 * votes so far settle it — any one approver, every approver, or a number of
 * them. An approver it escalated to decides alone.
 */
import type { ApprovalVote, WaitRecord } from './types';

/** Everyone who can decide a wait: its approvers, and whoever it escalated to. */
export const approversOf = (w: WaitRecord): string[] => [...new Set([...(w.approvers ?? (w.approver ? [w.approver] : [])), ...(w.escalatedTo ? [w.escalatedTo] : [])])];

/** The approvers who haven't voted yet. */
export const pendingApprovers = (w: WaitRecord): string[] => approversOf(w).filter((a) => !w.votes?.some((v) => v.by === a));

/** How many approvals settle a wait. */
export function approvalsNeeded(w: WaitRecord): number {
  const n = (w.approvers ?? []).length || 1;
  const rule = w.rule?.kind ?? 'any';
  return rule === 'all' ? n : rule === 'count' ? Math.min(Math.max(1, w.rule?.required ?? 1), n) : 1;
}

/** Whether a wait decides on its first vote: the `any` rule, or a vote by the approver it escalated to. */
export const decidesAlone = (w: WaitRecord, by: string | undefined): boolean => (w.rule?.kind ?? 'any') === 'any' || (!!by && by === w.escalatedTo);

/**
 * Records a vote on a wait whose rule needs several, and says whether the
 * votes now settle it. The vote's token stops working; a second vote from
 * the same approver is refused by the caller.
 */
export function addVote(w: WaitRecord, vote: ApprovalVote): { decision: 'approved' | 'rejected' | null; approvals: number; rejections: number; needed: number } {
  w.votes = [...(w.votes ?? []), vote];
  if (w.tokenApprovers) {
    w.tokenHashes = (w.tokenHashes ?? []).filter((h) => w.tokenApprovers![h] !== vote.by);
    for (const [h, a] of Object.entries(w.tokenApprovers)) if (a === vote.by) delete w.tokenApprovers[h];
  }
  const approvals = w.votes.filter((v) => v.decision === 'approved').length;
  const rejections = w.votes.length - approvals;
  const needed = approvalsNeeded(w);
  const n = (w.approvers ?? []).length || 1;
  // Settled once enough approve, or once too many rejected for enough ever to.
  const decision = approvals >= needed ? 'approved' : rejections > n - needed ? 'rejected' : null;
  return { decision, approvals, rejections, needed };
}
