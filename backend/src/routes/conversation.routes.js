import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { sendMessageValidator } from '../validators/conversation.validator.js';
import {
  handelMessage,
  getAllConversations,
  getMessagesByConversation,
} from '../controller/conversation.controller.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const ConversationRouter = Router();

/**
 * @POST 
 * @route /api/v1/conversation
 * @desc handle the user message
 * req.body should contain the user message and conversation ID (conversationId is optional)
 */

ConversationRouter.post('/', requireAuth, sendMessageValidator, validate, asyncHandler(handelMessage));
ConversationRouter.get('/', requireAuth, asyncHandler(getAllConversations));
ConversationRouter.get('/messages/:conversationId', requireAuth, asyncHandler(getMessagesByConversation));

export default ConversationRouter;
