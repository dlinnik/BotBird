import mongoose, { type Document, Schema, type Model, type Types } from 'mongoose';

export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'expired';

export interface IApprovalRequest extends Document {
  conversationId: Types.ObjectId;
  summary: string;
  requestedSchema?: Record<string, unknown>;
  status: ApprovalStatus;
  createdAt: Date;
  decidedAt?: Date;
}

const approvalRequestSchema = new Schema<IApprovalRequest>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    summary: { type: String, required: true },
    requestedSchema: { type: Schema.Types.Mixed },
    status: {
      type: String,
      enum: ['pending', 'approved', 'declined', 'expired'],
      default: 'pending',
      required: true,
    },
    decidedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

approvalRequestSchema.index({ conversationId: 1, status: 1, createdAt: -1 });

export const ApprovalRequest: Model<IApprovalRequest> = mongoose.model<IApprovalRequest>(
  'ApprovalRequest',
  approvalRequestSchema
);
