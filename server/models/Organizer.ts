import mongoose, { Schema, Document } from 'mongoose';

export interface IOrganizer extends Document {
  userId: mongoose.Types.ObjectId;
  organizationName: string;
  department: string;
  title: string;
  contactEmail: string;
  phone: string;
  bio: string;
  isApproved: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizerSchema = new Schema<IOrganizer>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    organizationName: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    title: { type: String, default: 'Event Lead', trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, default: '', trim: true },
    bio: { type: String, default: '', maxlength: 500 },
    isApproved: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Organizer = mongoose.model<IOrganizer>('Organizer', OrganizerSchema);
