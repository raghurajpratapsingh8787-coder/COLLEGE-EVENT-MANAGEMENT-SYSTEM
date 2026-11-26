import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  name: string;
  role: 'super_admin' | 'organizer' | 'student';
  department: string;
  phone: string;
  avatarUrl: string;
  isEmailVerified: boolean;
  verificationTokenHash?: string;
  resetPasswordTokenHash?: string;
  resetPasswordExpires?: Date;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: {
      type: String,
      enum: ['super_admin', 'organizer', 'student'],
      default: 'student',
      index: true,
    },
    department: { type: String, default: 'General', trim: true, maxlength: 100 },
    phone: { type: String, default: '', trim: true, maxlength: 30 },
    avatarUrl: { type: String, default: '' },
    isEmailVerified: { type: Boolean, default: false },
    verificationTokenHash: { type: String, select: false },
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
