import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workspaces = pgTable('workspaces', {
  id: text('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workspaceSnapshots = pgTable(
  'workspace_snapshots',
  {
    id: serial('id').primaryKey(),
    workspaceId: text('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    recordId: text('record_id').notNull(),
    kind: text('kind').notNull().default('c'),
    payload: jsonb('payload').notNull(),
    updatedBy: text('updated_by').notNull(),
    clientAt: bigint('client_at', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('workspace_record_unique_idx').on(table.workspaceId, table.recordId),
  ],
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: serial('id').primaryKey(),
    workspaceId: text('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull().default('owner'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('workspace_member_unique_idx').on(table.workspaceId, table.userId),
  ],
);

export const chatAttachments = pgTable(
  'chat_attachments',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    workerRecordId: text('worker_record_id').notNull(),
    mimeType: text('mime_type').notNull(),
    fileName: text('file_name').notNull(),
    size: integer('size').notNull().default(0),
    dataBase64: text('data_base64').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('chat_attachments_ws_worker_idx').on(table.workspaceId, table.workerRecordId),
  ],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    workerRecordId: text('worker_record_id').notNull(),
    senderRole: text('sender_role').notNull(), // 'owner' | 'worker'
    senderName: text('sender_name').notNull().default(''),
    msgType: text('msg_type').notNull().default('text'), // 'text' | 'voice' | 'image' | 'video' | 'file'
    text: text('text').notNull().default(''),
    attachmentId: text('attachment_id'),
    attachmentName: text('attachment_name'),
    attachmentMime: text('attachment_mime'),
    attachmentSize: integer('attachment_size'),
    durationSec: integer('duration_sec'),
    readByOwner: boolean('read_by_owner').notNull().default(false),
    readByWorker: boolean('read_by_worker').notNull().default(false),
    replyToId: text('reply_to_id'),
    replyPreview: text('reply_preview'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('chat_messages_thread_idx').on(table.workspaceId, table.workerRecordId, table.createdAt),
    index('chat_messages_ws_created_idx').on(table.workspaceId, table.createdAt),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(workspaceMembers),
}));

export const workspacesRelations = relations(workspaces, ({ many }) => ({
  members: many(workspaceMembers),
  snapshots: many(workspaceSnapshots),
  chatMessages: many(chatMessages),
}));

export const workspaceSnapshotsRelations = relations(workspaceSnapshots, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [workspaceSnapshots.workspaceId],
    references: [workspaces.id],
  }),
}));

export const workspaceMembersRelations = relations(workspaceMembers, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [workspaceMembers.workspaceId],
    references: [workspaces.id],
  }),
  user: one(users, {
    fields: [workspaceMembers.userId],
    references: [users.id],
  }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [chatMessages.workspaceId],
    references: [workspaces.id],
  }),
}));
