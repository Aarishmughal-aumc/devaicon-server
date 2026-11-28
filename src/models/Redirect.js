import mongoose from 'mongoose';

/**
 * A permanent (301) redirect set in the dashboard's Redirects module: an old
 * site address, usually a page written in code, sent to the page that now
 * covers it. Service pages built in the dashboard keep their own redirect on
 * the page (ServicePage.redirectTo); lib/redirects.js serves both as one map.
 */
const redirectSchema = new mongoose.Schema(
  {
    from: { type: String, required: true, unique: true, trim: true },
    to: { type: String, required: true, trim: true, index: true },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    createdBy: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
  },
  { timestamps: true, versionKey: false },
);

export const Redirect = mongoose.model('Redirect', redirectSchema);
