import { ProjectModel, normalizeProjectName } from '../models/project.model.js';
import { ConversationModel } from '../models/conversation.model.js';

export async function createProject({ user, name }) {
    const trimmedName = name.trim().replace(/\s+/g, ' ');
    return ProjectModel.create({
        user,
        name: trimmedName,
        normalizedName: normalizeProjectName(trimmedName),
    });
}

export async function findProjectsByUser(userId) {
    return ProjectModel.find({ user: userId }).sort({ createdAt: 1 });
}

export async function findProjectByIdAndUser(id, userId) {
    return ProjectModel.findOne({ _id: id, user: userId });
}

export async function renameProjectByIdAndUser(id, userId, name) {
    const trimmedName = name.trim().replace(/\s+/g, ' ');
    return ProjectModel.findOneAndUpdate(
        { _id: id, user: userId },
        { name: trimmedName, normalizedName: normalizeProjectName(trimmedName) },
        { new: true, runValidators: true },
    );
}

export async function deleteProjectByIdAndUser(id, userId) {
    const project = await ProjectModel.findOne({ _id: id, user: userId });
    if (!project) return null;
    await ConversationModel.updateMany({ project: project._id, user: userId }, { $unset: { project: 1 } });
    const deleted = await ProjectModel.deleteOne({ _id: project._id, user: userId });
    if (!deleted.deletedCount) return null;
    return project;
}
