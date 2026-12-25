import { Types } from 'mongoose';
import { ApprovalRequest } from '../models/ApprovalRequest.js';
import type { ApprovalDto } from '../types.js';

export const APPROVAL_TIMEOUT_MS = 30 * 60 * 1000;

interface PendingEntry {
  conversationId: string;
  resolve: (approved: boolean) => void;
  timer: NodeJS.Timeout;
}

const pending = new Map<string, PendingEntry>();

function toDto(doc: {
  _id: Types.ObjectId;
  summary: string;
  status: string;
  createdAt: Date;
}): ApprovalDto {
  return {
    id: doc._id.toString(),
    summary: doc.summary,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function createApprovalRequest(params: {
  conversationId: Types.ObjectId;
  summary: string;
  requestedSchema?: Record<string, unknown>;
}): Promise<{ id: string; approved: Promise<boolean> }> {
  const doc = await ApprovalRequest.create({
    conversationId: params.conversationId,
    summary: params.summary,
    requestedSchema: params.requestedSchema,
    status: 'pending',
  });

  let resolveFn!: (approved: boolean) => void;
  const approved = new Promise<boolean>((resolve) => {
    resolveFn = resolve;
  });

  const id = doc._id.toString();
  const timer = setTimeout(() => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    void ApprovalRequest.updateOne(
      { _id: doc._id, status: 'pending' },
      { status: 'expired', decidedAt: new Date() }
    );
    entry.resolve(false);
  }, APPROVAL_TIMEOUT_MS);

  pending.set(id, {
    conversationId: params.conversationId.toString(),
    resolve: (ok: boolean) => {
      clearTimeout(timer);
      pending.delete(id);
      resolveFn(ok);
    },
    timer,
  });

  return { id, approved };
}

export async function decideApproval(params: {
  id: string;
  conversationId: Types.ObjectId;
  approve: boolean;
}): Promise<'ok' | 'not_found' | 'already_decided' | 'expired'> {
  if (!Types.ObjectId.isValid(params.id)) return 'not_found';

  const doc = await ApprovalRequest.findOne({
    _id: params.id,
    conversationId: params.conversationId,
  });
  if (!doc) return 'not_found';
  if (doc.status !== 'pending') return 'already_decided';

  const entry = pending.get(params.id);
  if (!entry) {
    doc.status = 'expired';
    doc.decidedAt = new Date();
    await doc.save();
    return 'expired';
  }

  doc.status = params.approve ? 'approved' : 'declined';
  doc.decidedAt = new Date();
  await doc.save();
  entry.resolve(params.approve);
  return 'ok';
}

export function cancelPendingApprovals(conversationId: string): void {
  for (const [id, entry] of pending.entries()) {
    if (entry.conversationId === conversationId) {
      entry.resolve(false);
      void ApprovalRequest.updateOne(
        { _id: id, status: 'pending' },
        { status: 'declined', decidedAt: new Date() }
      );
    }
  }
}

export async function getPendingApproval(conversationId: Types.ObjectId): Promise<ApprovalDto | null> {
  const doc = await ApprovalRequest.findOne({
    conversationId,
    status: 'pending',
  })
    .sort({ createdAt: -1 })
    .lean();
  if (!doc) return null;

  // A pending record without an in-memory waiter is stale (e.g. after restart).
  if (!pending.has(doc._id.toString())) {
    await ApprovalRequest.updateOne(
      { _id: doc._id, status: 'pending' },
      { status: 'expired', decidedAt: new Date() }
    );
    return null;
  }

  return toDto(doc);
}
