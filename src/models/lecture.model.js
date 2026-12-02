const mongoose = require('mongoose');

const lectureSchema = new mongoose.Schema(
  {
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    videoProvider: { type: String, enum: ['youtube'], default: 'youtube' },
    youtubeVideoId: { type: String, required: true, trim: true },
    durationLabel: { type: String, default: '', trim: true },
    order: { type: Number, default: 1, min: 1 },
    isFree: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

lectureSchema.index({ courseId: 1, isActive: 1, order: 1 });

module.exports = mongoose.model('Lecture', lectureSchema);
