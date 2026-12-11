import mongoose from 'mongoose';

const aiMessageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mood_context: { type: String, default: '' },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    suggestions: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

aiMessageSchema.index({ userId: 1, created_at: 1 });

export const AiMessage = mongoose.model('AiMessage', aiMessageSchema);
