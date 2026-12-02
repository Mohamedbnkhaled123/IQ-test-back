const mongoose = require('mongoose');

const courseGrantSchema = new mongoose.Schema(
  {
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    nomineeName: { type: String, default: '', trim: true },
    nomineePhone: { type: String, required: true, trim: true },
    normalizedPhone: { type: String, required: true, index: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    amountPaid: { type: Number, default: 0, min: 0 },
    source: { type: String, enum: ['purchase', 'manual_admin'], required: true },
    status: { type: String, enum: ['available', 'revoked'], default: 'available', index: true }
  },
  { timestamps: true }
);

courseGrantSchema.index({ courseId: 1, userId: 1, status: 1 });
courseGrantSchema.index({ courseId: 1, normalizedPhone: 1, status: 1 });

module.exports = mongoose.model('CourseGrant', courseGrantSchema);
