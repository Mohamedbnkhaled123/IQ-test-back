const mongoose = require('mongoose');

const worksheetSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    titleEn: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    ageGroup: {
      type: String,
      enum: ['3-6', '6-9', '9-12', '3-7', '3-12'],
      required: true
    },
    difficulty: {
      type: String,
      enum: ['level_1', 'level_2', 'level_3', 'all_levels'],
      required: true
    },
    exerciseCategory: {
      type: String,
      enum: ['visual_perception', 'pre_writing', 'academic', 'all_skills'],
      required: true
    },
    bundleType: {
      type: String,
      enum: ['one_skill_one_level', 'one_skill_all_levels', 'all_skills_bundle'],
      required: true
    },
    skills: [{ type: String, trim: true }],
    previewFileId: { type: String, default: '', trim: true },
    previewUrl: { type: String, required: true, trim: true },
    coverImageUrl: { type: String, default: '', trim: true },
    fullDownloadUrl: { type: String, default: '', trim: true },
    price: { type: Number, default: 0, min: 0 },
    pageCountLabel: { type: String, default: 'معاينة مجانية', trim: true },
    order: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

worksheetSchema.index({ exerciseCategory: 1, difficulty: 1, ageGroup: 1, isActive: 1 });

module.exports = mongoose.model('Worksheet', worksheetSchema);
