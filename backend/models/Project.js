const mongoose = require('mongoose');

/**
 * Project Schema
 * Represents a store build/renovation project.
 */
const projectSchema = new mongoose.Schema(
  {
    name:      { type: String, required: true, trim: true },
    location:  { type: String, required: true, trim: true },
    budget:    { type: Number, required: true, min: 0 },
    startDate: { type: String, default: '' },
    endDate:   { type: String, default: '' },
    status: {
      type:    String,
      enum:    ['Planning', 'In Progress', 'On Hold', 'Completed'],
      default: 'Planning',
    },
  },
  { timestamps: true }   // adds createdAt + updatedAt automatically
);

module.exports = mongoose.model('Project', projectSchema);
