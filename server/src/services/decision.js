import { Report, Post, User, AuditLog, DECISIONS } from '../models/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { isNonEmptyString, isObjectId } from '../middleware/validate.js';

const ACTION_BY_DECISION = {
  dismiss: 'DISMISS',
  remove_post: 'REMOVE_POST',
  warn_author: 'WARN_AUTHOR',
  suspend_author: 'SUSPEND_AUTHOR'
};

export async function applyDecision(reportId, body, actor) {
  if (!isObjectId(reportId)) throw new HttpError(400, 'Invalid report id');

  const decision = body?.decision;
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!DECISIONS.includes(decision)) throw new HttpError(400, 'Invalid decision');
  if (!isNonEmptyString(reason, 1000)) {
    throw new HttpError(400, 'A written reason is required');
  }
  // Enforced in the API, not only in the Angular UI.
  if (decision === 'suspend_author' && actor.role !== 'admin') {
    throw new HttpError(403, 'Only an admin can suspend an author');
  }

  const report = await Report.findById(reportId);
  if (!report) throw new HttpError(404, 'Report not found');
  if (report.status === 'handled') {
    throw new HttpError(409, 'Closed report cannot be decided again');
  }

  const post = await Post.findById(report.post);
  const author = await User.findById(post.author);
  if (!post || !author) throw new HttpError(404, 'Post or author not found');

  const before = {
    reportStatus: report.status,
    postStatus: post.status,
    authorStatus: author.status
  };

  if (decision === 'remove_post') {
    post.status = 'removed';
    await post.save();
  } else if (decision === 'warn_author') {
    if (author.status === 'active') {
      author.status = 'warned';
      await author.save();
    }
  } else if (decision === 'suspend_author') {
    author.status = 'suspended';
    await author.save();
  }

  // One decision on a post closes every open report on that post.
  const now = new Date();
  const closed = await Report.updateMany(
    { post: report.post, status: 'open' },
    {
      $set: {
        status: 'handled',
        decision,
        decisionReason: reason,
        handledBy: actor._id,
        handledAt: now
      }
    }
  );

  await AuditLog.create({
    actor: actor._id,
    actorEmail: actor.email,
    action: ACTION_BY_DECISION[decision],
    targetType: 'report',
    targetId: report._id.toString(),
    before,
    after: {
      reportStatus: 'handled',
      decision,
      decisionReason: reason,
      postStatus: post.status,
      authorStatus: author.status,
      closedReports: closed.modifiedCount
    }
  });

  const updatedReport = await Report.findById(reportId);
  return {
    report: updatedReport,
    closedReports: closed.modifiedCount,
    post: { id: post._id.toString(), status: post.status },
    author: { id: author._id.toString(), status: author.status }
  };
}
