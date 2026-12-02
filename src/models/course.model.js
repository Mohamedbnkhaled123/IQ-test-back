const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    coverImageUrl: { type: String, default: '', trim: true },
    price: { type: Number, default: 0, min: 0 },
    order: { type: Number, default: 1, min: 1 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

courseSchema.index({ isActive: 1, order: 1 });

module.exports = mongoose.model('Course', courseSchema);
