const mongoose = require('mongoose');

const redirectSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    from: { type: String, required: true, trim: true, maxlength: 300 },
    to: { type: String, required: true, trim: true, maxlength: 300 },
    code: { type: String, enum: ['301', '302', '308'], default: '301' },
    hits: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

redirectSchema.index({ workspace: 1, from: 1 }, { unique: true });

module.exports = mongoose.model('Redirect', redirectSchema);
