import mongoose, { Schema, Document } from 'mongoose';

export interface ISystemSetting extends Document {
  key: string;
  institutionName: string;
  academicTerm: string;
  supportEmail: string;
  allowStudentSelfSignup: boolean;
  requireEventApproval: boolean;
  emailNotificationsEnabled: boolean;
  maxAnnouncementRecipients: number;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SystemSettingSchema = new Schema<ISystemSetting>(
  {
    key: { type: String, default: 'global', unique: true },
    institutionName: { type: String, default: 'Westfield Institute of Technology', trim: true },
    academicTerm: { type: String, default: 'Autumn 2026', trim: true },
    supportEmail: { type: String, default: 'events@quadra.edu', trim: true },
    allowStudentSelfSignup: { type: Boolean, default: true },
    requireEventApproval: { type: Boolean, default: true },
    emailNotificationsEnabled: { type: Boolean, default: true },
    maxAnnouncementRecipients: { type: Number, default: 1000, min: 10, max: 10000 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const SystemSetting = mongoose.model<ISystemSetting>('SystemSetting', SystemSettingSchema);
