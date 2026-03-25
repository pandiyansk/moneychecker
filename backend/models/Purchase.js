const mongoose = require('mongoose');

/**
 * Purchase Schema
 * Represents a single expense entry linked to a Project.
 */
const purchaseSchema = new mongoose.Schema(
  {
    projectId: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'Project',
      required: true,
    },
    section: {
      type:     String,
      required: true,
      enum:     ['Materials', 'Labour', 'One-time Cost'],
    },
    category: { type: String, required: true, trim: true },
    item:     { type: String, required: true, trim: true },
    amount:   { type: Number, required: true, min: 0 },
    date:     { type: String, required: true },   // stored as YYYY-MM-DD string
    notes:    { type: String, default: '', trim: true },

    /* Optional top-level summary fields (kept for report convenience) */
    storeName:   { type: String, default: '' },
    totalBudget: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/* Index for fast project-scoped queries */
purchaseSchema.index({ projectId: 1, date: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
