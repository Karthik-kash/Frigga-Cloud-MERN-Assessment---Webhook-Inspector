const mongoose = require('mongoose');

const localeSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    code: { type: String, required: true, trim: true, maxlength: 20 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    fallback: { type: String, trim: true, maxlength: 20, default: '' },
    active: { type: Boolean, default: false },
    primary: { type: Boolean, default: false },
  },
  { timestamps: true }
);

localeSchema.index({ workspace: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Locale', localeSchema);
