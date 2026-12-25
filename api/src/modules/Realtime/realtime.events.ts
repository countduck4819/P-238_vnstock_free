/** Socket.IO namespace and path shared with the web client. */
export const COMMUNITY_NAMESPACE = '/community';
export const COMMUNITY_SOCKET_PATH = '/api/socket.io';

/** Events the server pushes to clients. */
export const ServerEvent = {
  POST_CREATED: 'post:created',
  POST_DELETED: 'post:deleted',
  POST_LIKES: 'post:likes',
  COMMENT_CREATED: 'comment:created',
  COMMENT_DELETED: 'comment:deleted',
  MESSAGE_NEW: 'message:new',
  CONVERSATION_READ: 'conversation:read',
  TYPING: 'typing',
  PRESENCE_UPDATE: 'presence:update',
  NOTIFICATION_NEW: 'notification:new',
  GROUP_MESSAGE_NEW: 'group-message:new',
  GROUP_MESSAGE_DELETED: 'group-message:deleted',
  GROUP_READ: 'group:read',
  GROUP_TYPING: 'group:typing',
  /** Tư cách, vai trò hoặc cài đặt nhóm của người nhận vừa đổi. */
  GROUP_CHANGED: 'group:changed',
} as const;

/** Events clients send to the server. */
export const ClientEvent = {
  WATCH: 'watch',
  MESSAGE_SEND: 'message:send',
  CONVERSATION_READ: 'conversation:read',
  TYPING: 'typing',
  GROUP_MESSAGE_SEND: 'group-message:send',
  GROUP_READ: 'group:read',
  GROUP_TYPING: 'group:typing',
} as const;

export const userRoom = (userId: number) => `user:${userId}`;
export const sessionRoom = (sessionId: number) => `session:${sessionId}`;
export const groupRoom = (groupId: number) => `group:${groupId}`;
export const postRoom = (postId: number | string) => `post:${postId}`;
export const presenceRoom = (userId: number) => `presence:${userId}`;
export const FEED_ROOM = 'feed';
