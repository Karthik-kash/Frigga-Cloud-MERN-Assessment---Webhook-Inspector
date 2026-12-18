const mongoose = require('mongoose');

const pageSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    locale: { type: String, required: true, maxlength: 20 },
    slug: { type: String, required: true, maxlength: 200 },
    tag: { type: String, trim: true, maxlength: 30, default: 'PAGE' },
    summary: { type: String, maxlength: 500, default: '' },
    body: { type: String, maxlength: 50000, default: '' },
    status: { type: String, enum: ['Draft', 'Published'], default: 'Draft' },
    publishedAt: Date,
    seoTitle: { type: String, trim: true, maxlength: 120, default: '' },
    seoDescription: { type: String, trim: true, maxlength: 320, default: '' },
    robots: { type: String, enum: ['index, follow', 'noindex, follow', 'noindex, nofollow'], default: 'index, follow' },
  },
  { timestamps: true }
);

// One URL per locale per workspace.
pageSchema.index({ workspace: 1, locale: 1, slug: 1 }, { unique: true });
pageSchema.index({ workspace: 1, updatedAt: -1 });

module.exports = mongoose.model('Page', pageSchema);
