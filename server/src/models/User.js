import mongoose from 'mongoose';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: emailPattern
    },
    // Hidden by default; login explicitly selects it with .select('+passwordHash').
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'moderator', 'admin'], default: 'user' },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    status: {
      type: String,
      enum: ['active', 'warned', 'suspended'],
      default: 'active'
    }
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
