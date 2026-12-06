# Zevyq chat design

Source: [Figma Page 1](https://www.figma.com/design/KgodeCF03fjEZrWOtQBwmo/Untitled?node-id=0-1).
Inspected through Figma MCP metadata, design context, and screenshots on 2026-11-29.

## Frames

| Surface | Light | Dark | Reference size |
| --- | --- | --- | --- |
| Desktop | 2:2 | 4:194 | 1280 by 860 |
| Mobile | 4:272 | 4:346 | 390 by 900 |
| Mobile drawer | 4:420 | 4:431 | 390 by 900 |
| Composer states | 4:164 | Same state sheet | 784 by 696 |

## Character and build mandate

A quiet workspace with a narrow conversation sidebar, a generous reading column,
and a grounded composer. The interface follows the reference composition, without
shipping its sample conversations, fictional profile, or timed reply simulation.

1. Sidebar: wordmark, New chat, projects with their conversations, regular chat history, and real account details.
2. Header: current conversation title on desktop; menu and centered wordmark on mobile; theme control.
3. Scrollable conversation: right aligned user bubbles and open assistant responses, with copyable code blocks.
4. Bottom composer: multiline input, Send or Stop, accuracy note. Keep it in the
   layout below the scrollable conversation so messages never pass behind it.

Desktop sidebar width is 264 px. The mobile drawer is 300 px, capped to leave a
dismiss area on narrow phones. The desktop/mobile breakpoint is 768 px. The
reading column and composer share a 760 px maximum width. Header height is 64 px.
Desktop content gutters are 32 px, mobile gutters 16 px. Message gaps are 28/24 px.
Composer radius is 16 px, prompt radius 10 px, and code radius 10 px. The composer
has a 120 px minimum height and grows for multiline drafts. The viewport uses dynamic
height and safe areas.

## Typography, tokens, and assets

Reuse the installed Inter 400/500/600 font and the semantic color tokens in
[styles.css](../../styles.css). Chat layout tokens live in [chat.css](./UI/chat.css).
Source body sizes are 15/25 px desktop and 14/24 px mobile, heading 22/30 and
20/28, navigation 13/22, labels 12/22. Mobile input remains 16 px to avoid input zoom.
Use the existing monospace system stack instead of adding IBM Plex Mono solely for code.

Use ink, surface, sidebar, muted, and line neutrals with a chat-scoped cobalt primary
(#2456a4 in light mode, #91b9ff in dark mode). Selected rows derive a tinted primary
background. Light content is white, dark content uses the existing near-black canvas.
Keep this chat accent scoped here; do not change colors of other pages.
Reuse Lucide menu, close, and theme icons; render the simple assistant dot in CSS.
The API has no profile image field, so use the real user's initial, not Figma's sample portrait.

## Real behavior

Add protected `/chat` and `/chat/:conversationId` routes; preserve all existing routes
and auth redirects. Add a minimal entry link to the existing account page.
Projects group conversations only. A user can create and rename projects, start a
chat inside a project, move existing chats between projects and regular history,
and delete a project without deleting its chats. Project names are unique per user
after trimming spaces and ignoring capitalization. Conversation rows use a vertical
overflow menu for copying a chat link and moving the chat between project and regular
history; conversation rename and delete are not available.
GET `/api/v1/project` lists projects; the project API supports create, rename, and
delete. GET `/api/v1/conversation` lists history; GET `/api/v1/conversation/messages/:id`
loads messages; POST `/api/v1/conversation` streams metadata and text via SSE.
Use the existing refresh lifecycle and memory only access tokens. Store chat state
in Redux and clear it on logout or account change. Keep API, State, Hooks, and UI layers.

Stop aborts the browser request; the current backend may finish saving its reply.
Do not claim to cancel server computation. Show a reload action after stopping.
Do not invent attachment, model picker, conversation deletion, or conversation renaming APIs.
Provide loading, empty, failure, keyboard, clipboard, and mobile dialog states.

Direct screenshots succeeded for desktop light, mobile dark, and both drawers.
The remaining direct screenshot calls hit Figma's plan limit; their design context
included renders. This does not change the inspected specifications.
