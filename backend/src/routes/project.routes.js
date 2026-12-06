import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
    createUserProject,
    deleteUserProject,
    getUserProjects,
    renameUserProject,
} from '../controller/project.controller.js';
import {
    createProjectValidator,
    deleteProjectValidator,
    renameProjectValidator,
} from '../validators/project.validator.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(getUserProjects));
router.post('/', createProjectValidator, validate, asyncHandler(createUserProject));
router.patch('/:projectId', renameProjectValidator, validate, asyncHandler(renameUserProject));
router.delete('/:projectId', deleteProjectValidator, validate, asyncHandler(deleteUserProject));

export default router;
