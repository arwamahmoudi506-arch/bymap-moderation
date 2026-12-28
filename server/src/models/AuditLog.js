import mongoose from 'mongoose';

export const AUDIT_ACTIONS = [
  'LOGIN',
  'DISMISS',
  'REMOVE_POST',
  'WARN_AUTHOR',
  'SUSPEND_AUTHOR'
];

// Append-only: createdAt only, no updatedAt.
const auditSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorEmail: { type: String, required: true, trim: true },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    targetType: {
      type: String,
      enum: ['session', 'report', 'post', 'user'],
      required: true
    },
    targetId: { type: String, default: '' },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditSchema.index({ createdAt: -1 });
auditSchema.index({ action: 1, createdAt: -1 });

// Defensive rule at the model level: an audit entry can only be inserted.
function blockChange() {
  throw new Error('Audit log is append-only');
}

auditSchema.pre('save', function (next) {
  if (!this.isNew) return next(blockChange());
  next();
});

for (const op of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete'
]) {
  auditSchema.pre(op, function (next) {
    next(blockChange());
  });
}

export const AuditLog = mongoose.model('AuditLog', auditSchema);
