import mongoose from 'mongoose';

const citySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 }
  },
  { timestamps: true }
);

citySchema.index({ name: 1 }, { unique: true });

export const City = mongoose.model('City', citySchema);
