import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { generateTitle } from '../services/ai/ai-title.services.js';
import {
    createConversation,
    findConversationByIdAndUser,
    findConversationsByUser,
    updateConversationProject,
} from '../DAO/conversation.dao.js';
import { findProjectByIdAndUser } from '../DAO/project.dao.js';
import { findMessagesByConversation, createMessage } from '../DAO/message.dao.js';
import model from '../services/ai/main.service.js';
import { HumanMessage, AIMessage } from 'langchain';

export async function handelMessage(req, res, next) {
    const { content, conversation: conversationId } = req.body;
    const { projectId } = req.body;
    const user = req.user;

    let conversation = null;

    if (!conversationId) {
        /**
         * create a new conversation if it doesn't exist
         */
        if (projectId && !(await findProjectByIdAndUser(projectId, user.id))) {
            return next(new AppError(404, 'Project not found'));
        }
        const title = await generateTitle(content);
        conversation = await createConversation({ user: user.id, title, ...(projectId ? { project: projectId } : {}) });

    } else {
        conversation = await findConversationByIdAndUser(conversationId, user.id);

        if (!conversation) {
            return next(new AppError(404, "Conversation not found"));
        }
    }



    const messages = (await findMessagesByConversation(conversation.id)).map(msg => {
        if (msg.role == 'user') {
            return new HumanMessage(msg.content);
        } else if (msg.role == 'assistant') {
            return new AIMessage(msg.content);
        }
        return null;
    }).filter(Boolean);

    messages.push(new HumanMessage(content));

    await createMessage({
        role: "user",
        content: content,
        conversation: conversation._id
    })

    const stream = await model.stream(messages);

    // ––––––––––––––––––––– set headers for SSE ––––––––––––––––––––––

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // ––––––––––––––––––––– send conversation details via SSE –––––––––––––––––––––

    res.write(`data: ${JSON.stringify({
        conversationId: conversation.id,
        title: conversation.title,
        projectId: conversation.project?.toString() || null,
    })}\n\n`);


    let aiChunk = null;

    for await (const chunk of stream) {
        if (aiChunk === null) {
            aiChunk = chunk;
        } else {
            aiChunk = aiChunk.concat(chunk);
        }

        res.write(`data: ${JSON.stringify({ chunk: chunk.content })}\n\n`);
    }
    // ––––––––––––––––––––– end of SSE –––––––––––––––––––––

    res.end();

    await createMessage({
        role: "assistant",
        content: aiChunk.content,
        conversation: conversation._id
    });
}

/**
 * @GET
 * @route /api/v1/conversation/
 * @desc get all the conversation of the user
 */

export async function getAllConversations(req, res) {
    const user = req.user;
    const conversations = await findConversationsByUser(user.id);
    return sendSuccess(res, 200, 'Conversations fetched successfully', { conversations });
}


/**
 * @GET
 * @route /api/v1/conversation/messages/:conversationId
 * @desc get all messages of a specific conversation
 */

export async function getMessagesByConversation(req, res, next) {
    const { conversationId } = req.params;
    const user = req.user;

    //––––––––––––––––––––– check ownership of the conversation –––––––––––––––––––––
    const conversation = await findConversationByIdAndUser(conversationId, user.id);

    if (!conversation) {
        return next(new AppError(404, 'Conversation not found'));
    }

    const messages = await findMessagesByConversation(conversation.id);

    return sendSuccess(res, 200, 'Messages fetched successfully', { messages });
}

export async function moveConversationToProject(req, res, next) {
    const { conversationId } = req.params;
    const { projectId } = req.body;
    const userId = req.user.id;

    if (projectId && !(await findProjectByIdAndUser(projectId, userId))) {
        return next(new AppError(404, 'Project not found'));
    }

    const conversation = await updateConversationProject(conversationId, userId, projectId);
    if (!conversation) return next(new AppError(404, 'Conversation not found'));
    return sendSuccess(res, 200, 'Conversation moved successfully', { conversation });
}
