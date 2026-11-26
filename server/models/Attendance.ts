import mongoose, { Schema, Document } from 'mongoose';

export interface IAttendance extends Document {
  eventId: mongoose.Types.ObjectId;
  registrationId: mongoose.Types.ObjectId;
  ticketId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  checkedInBy: mongoose.Types.ObjectId;
  checkedInAt: Date;
  method: 'qr_scan' | 'manual_token';
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    registrationId: { type: Schema.Types.ObjectId, ref: 'EventRegistration', required: true, unique: true },
    ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    checkedInBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    checkedInAt: { type: Date, default: Date.now },
    method: { type: String, enum: ['qr_scan', 'manual_token'], default: 'qr_scan' },
  },
  { timestamps: true }
);

export const Attendance = mongoose.model<IAttendance>('Attendance', AttendanceSchema);
