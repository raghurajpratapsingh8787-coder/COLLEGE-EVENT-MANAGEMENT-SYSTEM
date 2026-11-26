import mongoose, { Schema, Document } from 'mongoose';

export interface IAnnouncement extends Document {
  eventId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  title: string;
  message: string;
  targetAudience: 'all_registered' | 'confirmed_only' | 'waitlisted_only';
  recipientCount: number;
  sentAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AnnouncementSchema = new Schema<IAnnouncement>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 2000 },
    targetAudience: {
      type: String,
      enum: ['all_registered', 'confirmed_only', 'waitlisted_only'],
      default: 'all_registered',
    },
    recipientCount: { type: Number, default: 0 },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const Announcement = mongoose.model<IAnnouncement>('Announcement', AnnouncementSchema);
