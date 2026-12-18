const mongoose = require('mongoose');

const mediaSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    format: { type: String, enum: ['WEBP', 'SVG', 'PDF'], required: true },
    dims: { type: String, trim: true, maxlength: 40, default: '' },
    size: { type: String, trim: true, maxlength: 20, default: '' },
    alt: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Media', mediaSchema);
