import mongoose from 'mongoose';

export const REPORT_REASONS = ['spam', 'scam', 'hateful content', 'other'];
export const REPORT_STATUSES = ['open', 'handled'];
export const DECISIONS = ['dismiss', 'remove_post', 'warn_author', 'suspend_author'];

const reportSchema = new mongoose.Schema(
  {
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Copied from the post so city filtering and stats stay fast and simple.
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    status: { type: String, enum: REPORT_STATUSES, default: 'open' },
    decision: { type: String, enum: DECISIONS, default: null },
    decisionReason: { type: String, trim: true, maxlength: 1000, default: null },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    handledAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// Oldest first queue and fast lookup of open reports on the same post.
reportSchema.index({ status: 1, createdAt: 1 });
reportSchema.index({ post: 1, status: 1 });
reportSchema.index({ reason: 1, status: 1 });

export const Report = mongoose.model('Report', reportSchema);
