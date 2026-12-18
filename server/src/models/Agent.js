const mongoose = require('mongoose');

const agentSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    kind: { type: String, enum: ['translation', 'seo', 'alt-text', 'form-triage'], required: true },
    name: { type: String, required: true },
    trigger: { type: String, required: true },
    description: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Agent', agentSchema);
