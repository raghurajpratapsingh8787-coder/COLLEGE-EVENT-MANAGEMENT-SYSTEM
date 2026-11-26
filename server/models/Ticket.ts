import mongoose, { Schema, Document } from 'mongoose';

export type TicketStatus = 'valid' | 'used' | 'cancelled' | 'expired';

export interface ITicket extends Document {
  ticketCode: string;
  signedToken: string;
  registrationId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  status: TicketStatus;
  issuedAt: Date;
  checkedInAt?: Date;
  checkedInBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TicketSchema = new Schema<ITicket>(
  {
    ticketCode: { type: String, required: true, unique: true, uppercase: true, index: true },
    signedToken: { type: String, required: true, unique: true },
    registrationId: { type: Schema.Types.ObjectId, ref: 'EventRegistration', required: true, unique: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['valid', 'used', 'cancelled', 'expired'],
      default: 'valid',
      index: true,
    },
    issuedAt: { type: Date, default: Date.now },
    checkedInAt: { type: Date },
    checkedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Ticket = mongoose.model<ITicket>('Ticket', TicketSchema);
