const mongoose = require('mongoose');

const worksheetGrantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    worksheetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Worksheet', required: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    amountPaid: { type: Number, default: 0, min: 0 },
    source: {
      type: String,
      enum: ['purchase', 'manual_admin'],
      required: true
    },
    status: {
      type: String,
      enum: ['available', 'revoked'],
      default: 'available'
    }
  },
  { timestamps: true }
);

worksheetGrantSchema.index({ userId: 1, worksheetId: 1, status: 1 });

module.exports = mongoose.model('WorksheetGrant', worksheetGrantSchema);
