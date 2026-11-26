import mongoose, { Schema, Document } from 'mongoose';

export type RegistrationStatus =
  | 'pending'
  | 'confirmed'
  | 'waitlisted'
  | 'cancelled'
  | 'attended'
  | 'no_show';

export interface IEventRegistration extends Document {
  eventId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  studentName: string;
  studentId: string;
  collegeEmail: string;
  phone: string;
  department: string;
  course: string;
  semester: number;
  status: RegistrationStatus;
  registeredAt: Date;
  cancelledAt?: Date;
  checkedInAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EventRegistrationSchema = new Schema<IEventRegistration>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    studentName: { type: String, required: true, trim: true },
    studentId: { type: String, required: true, trim: true, uppercase: true },
    collegeEmail: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true, index: true },
    course: { type: String, required: true, trim: true },
    semester: { type: Number, required: true, min: 1, max: 12 },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'waitlisted', 'cancelled', 'attended', 'no_show'],
      default: 'confirmed',
      index: true,
    },
    registeredAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date },
    checkedInAt: { type: Date },
  },
  { timestamps: true }
);

// Prevent duplicate active registrations per student per event
EventRegistrationSchema.index(
  { eventId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { status: { $ne: 'cancelled' } } }
);

export const EventRegistration = mongoose.model<IEventRegistration>(
  'EventRegistration',
  EventRegistrationSchema
);
