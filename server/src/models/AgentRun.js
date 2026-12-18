const mongoose = require('mongoose');

const agentRunSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
  agent: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent' },
  agentName: { type: String, required: true },
  summary: { type: String, required: true },
  durationMs: { type: Number, default: 0 },
  // Run logs expire after 30 days.
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 30 } },
});

agentRunSchema.index({ workspace: 1, createdAt: -1 });

module.exports = mongoose.model('AgentRun', agentRunSchema);
