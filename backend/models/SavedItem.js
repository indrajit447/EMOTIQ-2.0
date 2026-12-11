import mongoose from 'mongoose';

const savedItemSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    item_type: { type: String, enum: ['movie', 'book', 'music'], required: true },
    external_id: { type: String, required: true, maxlength: 160 },
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    image_url: { type: String, default: '' },
    mood_tag: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

savedItemSchema.index({ userId: 1, item_type: 1, external_id: 1 }, { unique: true });

export const SavedItem = mongoose.model('SavedItem', savedItemSchema);
