import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ---------- Better Auth core tables ----------

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: text('role', { enum: ['super_admin', 'admin', 'user'] })
    .notNull()
    .default('user'),
  isGuest: boolean('is_guest').notNull().default(false),
  createdFromIp: text('created_from_ip'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ---------- App tables ----------

// Fila singleton (id fijo = 1) con la config editable por super admin
export const appSettings = pgTable('app_settings', {
  id: integer('id').primaryKey().default(1),
  authPasswordEnabled: boolean('auth_password_enabled').notNull().default(true),
  authMagicLinkEnabled: boolean('auth_magic_link_enabled').notNull().default(false),
  authDomainRestrictEnabled: boolean('auth_domain_restrict_enabled').notNull().default(false),
  bypassAuthEnabled: boolean('bypass_auth_enabled').notNull().default(false),
  allowedDomains: text('allowed_domains').array().notNull().default([]),
  featureVoteBudget: integer('feature_vote_budget').notNull().default(10),
  toolVoteBudget: integer('tool_vote_budget').notNull().default(5),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const tools = pgTable('tools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  status: text('status', { enum: ['existing', 'suggested', 'in_development'] })
    .notNull()
    .default('suggested'),
  difficulty: text('difficulty', { enum: ['simple', 'media', 'compleja'] }),
  progressNote: text('progress_note'),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const features = pgTable('features', {
  id: text('id').primaryKey(),
  toolId: text('tool_id')
    .notNull()
    .references(() => tools.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  status: text('status', { enum: ['open', 'in_development', 'done', 'archived'] })
    .notNull()
    .default('open'),
  difficulty: text('difficulty', { enum: ['simple', 'media', 'compleja'] }),
  progressNote: text('progress_note'),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const featureVotes = pgTable(
  'feature_votes',
  {
    id: text('id').primaryKey(),
    featureId: text('feature_id')
      .notNull()
      .references(() => features.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('feature_votes_feature_user_idx').on(t.featureId, t.userId)],
);

export const toolVotes = pgTable(
  'tool_votes',
  {
    id: text('id').primaryKey(),
    toolId: text('tool_id')
      .notNull()
      .references(() => tools.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('tool_votes_tool_user_idx').on(t.toolId, t.userId)],
);

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  entityType: text('entity_type', { enum: ['feature', 'tool'] }).notNull(),
  entityId: text('entity_id').notNull(),
  entityTitle: text('entity_title').notNull(),
  status: text('status').notNull(),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const comments = pgTable('comments', {
  id: text('id').primaryKey(),
  entityType: text('entity_type', { enum: ['feature', 'tool'] }).notNull(),
  entityId: text('entity_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// ---------- Relations (para queries anidadas) ----------

export const userRelations = relations(user, ({ many }) => ({
  tools: many(tools),
  features: many(features),
  featureVotes: many(featureVotes),
  toolVotes: many(toolVotes),
}));

export const toolsRelations = relations(tools, ({ many, one }) => ({
  features: many(features),
  votes: many(toolVotes),
  creator: one(user, { fields: [tools.createdBy], references: [user.id] }),
}));

export const featuresRelations = relations(features, ({ many, one }) => ({
  tool: one(tools, { fields: [features.toolId], references: [tools.id] }),
  votes: many(featureVotes),
  creator: one(user, { fields: [features.createdBy], references: [user.id] }),
}));

export const featureVotesRelations = relations(featureVotes, ({ one }) => ({
  feature: one(features, { fields: [featureVotes.featureId], references: [features.id] }),
  user: one(user, { fields: [featureVotes.userId], references: [user.id] }),
}));

export const toolVotesRelations = relations(toolVotes, ({ one }) => ({
  tool: one(tools, { fields: [toolVotes.toolId], references: [tools.id] }),
  user: one(user, { fields: [toolVotes.userId], references: [user.id] }),
}));
