import mongoose from 'mongoose';

export function normalizeProjectName(name) {
    return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

export const projectSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    normalizedName: { type: String, required: true },
}, { timestamps: true });

projectSchema.index({ user: 1, normalizedName: 1 }, { unique: true });
projectSchema.index({ user: 1, createdAt: 1 });
projectSchema.set('toJSON', {
    transform(_document, value) {
        delete value.normalizedName;
        return value;
    },
});

export const ProjectModel = mongoose.model('Project', projectSchema);
