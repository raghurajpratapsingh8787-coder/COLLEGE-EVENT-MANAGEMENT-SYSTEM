import mongoose, { Schema, Document } from 'mongoose';

export type NotificationType =
  | 'registration_confirmed'
  | 'ticket_generated'
  | 'event_reminder'
  | 'event_updated'
  | 'event_cancelled'
  | 'deadline_reminder'
  | 'waitlist_promoted'
  | 'event_approval'
  | 'announcement';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  eventId?: mongoose.Types.ObjectId;
  isRead: boolean;
  readAt?: Date;
  link: string;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'registration_confirmed',
        'ticket_generated',
        'event_reminder',
        'event_updated',
        'event_cancelled',
        'deadline_reminder',
        'waitlist_promoted',
        'event_approval',
        'announcement',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
    link: { type: String, default: '' },
  },
  { timestamps: true }
);

NotificationSchema.index({ userId: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
