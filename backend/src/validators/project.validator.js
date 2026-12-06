import { body, param } from 'express-validator';

const projectName = body('name')
    .exists()
    .withMessage('Project name is required').bail()
    .isString()
    .withMessage('Project name must be a string').bail()
    .trim()
    .notEmpty()
    .withMessage('Project name cannot be empty').bail()
    .isLength({ max: 80 })
    .withMessage('Project name cannot exceed 80 characters')

export const createProjectValidator = [projectName];
export const renameProjectValidator = [param('projectId').isMongoId().withMessage('Project id must be valid'), projectName];
export const deleteProjectValidator = [param('projectId').isMongoId().withMessage('Project id must be valid')];

export const moveConversationValidator = [
    param('conversationId').isMongoId().withMessage('Conversation id must be valid'),
    body('projectId')
        .exists()
        .withMessage('Project id is required. Use null to move the chat to regular history')
        .bail()
        .custom((value) => value === null || (typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)))
        .withMessage('Project id must be a valid id or null'),
];
