import mongoose from 'mongoose';

const zoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true, index: true }
  },
  { timestamps: true }
);

zoneSchema.index({ city: 1, name: 1 }, { unique: true });

export const Zone = mongoose.model('Zone', zoneSchema);
