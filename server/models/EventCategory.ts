import mongoose, { Schema, Document } from 'mongoose';

export interface IEventCategory extends Document {
  name: string;
  slug: string;
  description: string;
  color: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const EventCategorySchema = new Schema<IEventCategory>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, default: '', maxlength: 300 },
    color: { type: String, default: '#4f46e5' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const EventCategory = mongoose.model<IEventCategory>('EventCategory', EventCategorySchema);
