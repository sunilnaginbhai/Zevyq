import mongoose from 'mongoose';

export const conversationSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    title: { type: String, required: true, trim: true, maxlength: 120, default: 'New conversation' },
    lastMessage: { type: Date, default: null },
}, { timestamps: { createdAt: 'createdAt', updatedAt: 'lastUpdate' } });

// Supports listing a user's conversations, most recently active first.
conversationSchema.index({ user: 1, lastMessage: -1 });
conversationSchema.index({ user: 1, project: 1, lastMessage: -1 });

export const ConversationModel = mongoose.model('Conversation', conversationSchema);