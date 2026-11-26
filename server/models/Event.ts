import mongoose, { Schema, Document } from 'mongoose';

export type EventType =
  | 'Technical'
  | 'Cultural'
  | 'Sports'
  | 'Academic'
  | 'Workshop'
  | 'Seminar'
  | 'Competition'
  | 'Fest'
  | 'Other';

export type EventStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'published'
  | 'registration_open'
  | 'registration_closed'
  | 'completed'
  | 'cancelled';

export interface IEvent extends Document {
  eventCode: string;
  title: string;
  description: string;
  bannerUrl: string;
  categoryId: mongoose.Types.ObjectId;
  organizerId: mongoose.Types.ObjectId;
  organizerName: string;
  department: string;
  venue: string;
  eventDate: Date;
  startTime: string;
  endTime: string;
  registrationDeadline: Date;
  maxParticipants: number;
  registeredCount: number;
  waitlistCount: number;
  attendedCount: number;
  registrationFee: number;
  eventType: EventType;
  status: EventStatus;
  rules: string;
  contactInfo: string;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const EventSchema = new Schema<IEvent>(
  {
    eventCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160, index: true },
    description: { type: String, required: true, maxlength: 4000 },
    bannerUrl: { type: String, default: '' },
    categoryId: { type: Schema.Types.ObjectId, ref: 'EventCategory', required: true, index: true },
    organizerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organizerName: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true, index: true },
    venue: { type: String, required: true, trim: true },
    eventDate: { type: Date, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    registrationDeadline: { type: Date, required: true },
    maxParticipants: { type: Number, required: true, min: 1, max: 10000 },
    registeredCount: { type: Number, default: 0, min: 0 },
    waitlistCount: { type: Number, default: 0, min: 0 },
    attendedCount: { type: Number, default: 0, min: 0 },
    registrationFee: { type: Number, default: 0, min: 0 },
    eventType: {
      type: String,
      enum: ['Technical', 'Cultural', 'Sports', 'Academic', 'Workshop', 'Seminar', 'Competition', 'Fest', 'Other'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: [
        'draft',
        'pending_approval',
        'approved',
        'published',
        'registration_open',
        'registration_closed',
        'completed',
        'cancelled',
      ],
      default: 'draft',
      index: true,
    },
    rules: { type: String, default: 'Carry a valid college ID card and your Quadra digital QR pass.' },
    contactInfo: { type: String, required: true, trim: true },
    featured: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

EventSchema.index({ title: 'text', description: 'text', organizerName: 'text', venue: 'text' });

export const Event = mongoose.model<IEvent>('Event', EventSchema);
