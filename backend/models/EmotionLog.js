import mongoose from 'mongoose';

const emotionLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mood: { type: String, required: true },
    source: { type: String, enum: ['camera', 'photo', 'manual'], default: 'manual' },
    confidence: { type: Number, default: 1.0, min: 0, max: 1 },
    note: { type: String, default: '', maxlength: 1500 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

emotionLogSchema.index({ userId: 1, created_at: -1 });

export const EmotionLog = mongoose.model('EmotionLog', emotionLogSchema);
