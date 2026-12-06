import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
    createProject,
    deleteProjectByIdAndUser,
    findProjectsByUser,
    renameProjectByIdAndUser,
} from '../DAO/project.dao.js';

export async function createUserProject(req, res) {
    const project = await createProject({ user: req.user.id, name: req.body.name });
    return sendSuccess(res, 201, 'Project created successfully', { project });
}

export async function getUserProjects(req, res) {
    const projects = await findProjectsByUser(req.user.id);
    return sendSuccess(res, 200, 'Projects fetched successfully', { projects });
}

export async function renameUserProject(req, res, next) {
    const project = await renameProjectByIdAndUser(req.params.projectId, req.user.id, req.body.name);
    if (!project) return next(new AppError(404, 'Project not found'));
    return sendSuccess(res, 200, 'Project renamed successfully', { project });
}

export async function deleteUserProject(req, res, next) {
    const project = await deleteProjectByIdAndUser(req.params.projectId, req.user.id);
    if (!project) return next(new AppError(404, 'Project not found'));
    return sendSuccess(res, 200, 'Project deleted successfully', { project: { id: project.id } });
}
