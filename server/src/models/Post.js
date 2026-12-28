import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    placeName: { type: String, required: true, trim: true, maxlength: 120 },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zone: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', required: true },
    status: { type: String, enum: ['active', 'removed'], default: 'active' }
  },
  { timestamps: true }
);

postSchema.index({ createdAt: 1 });

export const Post = mongoose.model('Post', postSchema);
