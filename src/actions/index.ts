import { randomUUID } from 'node:crypto';
import { defineAction, ActionError, type ActionAPIContext } from 'astro:actions';
import { z } from 'astro/zod';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db';
import { appSettings, tools, features, featureVotes, toolVotes, user, notifications, comments } from '../db/schema';
import { t, parseLang } from '../i18n/translations';

async function notifyStatusChange(
  entityType: 'feature' | 'tool',
  entity: { id: string; createdBy: string | null } & Record<string, unknown>,
  title: string,
  status: string,
  actingUserId: string,
) {
  if (!entity.createdBy || entity.createdBy === actingUserId) return;
  await db.insert(notifications).values({
    id: randomUUID(),
    userId: entity.createdBy,
    entityType,
    entityId: entity.id,
    entityTitle: title,
    status,
  });
}

async function notifyNewComment(entityType: 'feature' | 'tool', entityId: string, commenterUserId: string) {
  const [entity] =
    entityType === 'feature'
      ? await db.select({ createdBy: features.createdBy, title: features.title }).from(features).where(eq(features.id, entityId)).limit(1)
      : await db.select({ createdBy: tools.createdBy, title: tools.name }).from(tools).where(eq(tools.id, entityId)).limit(1);
  if (!entity || !entity.createdBy || entity.createdBy === commenterUserId) return;
  await db.insert(notifications).values({
    id: randomUUID(),
    userId: entity.createdBy,
    entityType,
    entityId,
    entityTitle: entity.title,
    status: 'comment',
  });
}

type SessionUser = { id: string; role: 'super_admin' | 'admin' | 'user' };

function langOf(context: ActionAPIContext) {
  return parseLang(context.cookies.get('lang')?.value);
}

function requireUser(context: ActionAPIContext): SessionUser {
  const sessionUser = context.locals.user as SessionUser | null;
  if (!sessionUser) {
    throw new ActionError({ code: 'UNAUTHORIZED', message: t(langOf(context), 'actionErrors.needLogin') });
  }
  return sessionUser;
}

function requireAdmin(context: ActionAPIContext): SessionUser {
  const sessionUser = requireUser(context);
  if (sessionUser.role !== 'admin' && sessionUser.role !== 'super_admin') {
    throw new ActionError({ code: 'FORBIDDEN', message: t(langOf(context), 'actionErrors.requireAdmin') });
  }
  return sessionUser;
}

function requireSuperAdmin(context: ActionAPIContext): SessionUser {
  const sessionUser = requireUser(context);
  if (sessionUser.role !== 'super_admin') {
    throw new ActionError({ code: 'FORBIDDEN', message: t(langOf(context), 'actionErrors.requireSuperAdmin') });
  }
  return sessionUser;
}

const GUEST_RATE_LIMIT = 3;

function getClientIp(context: ActionAPIContext): string | null {
  const forwarded = context.request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return context.request.headers.get('x-real-ip');
}

async function getSettings(context: ActionAPIContext) {
  const [row] = await db.select().from(appSettings).limit(1);
  if (!row) {
    throw new ActionError({ code: 'INTERNAL_SERVER_ERROR', message: t(langOf(context), 'actionErrors.settingsNotInit') });
  }
  return row;
}

export const server = {
  createGuestIdentity: defineAction({
    input: z.object({ name: z.string().min(2).max(60) }),
    handler: async (input, context) => {
      if (context.locals.user) {
        throw new ActionError({ code: 'BAD_REQUEST', message: t(langOf(context), 'actionErrors.alreadyIdentified') });
      }
      const settings = await getSettings(context);
      if (!settings.bypassAuthEnabled) {
        throw new ActionError({ code: 'FORBIDDEN', message: t(langOf(context), 'actionErrors.bypassDisabled') });
      }

      const ip = getClientIp(context);
      if (ip) {
        const [{ count }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(user)
          .where(
            and(
              eq(user.isGuest, true),
              eq(user.createdFromIp, ip),
              sql`${user.createdAt} > now() - interval '24 hours'`,
            ),
          );
        if (count >= GUEST_RATE_LIMIT) {
          throw new ActionError({ code: 'BAD_REQUEST', message: t(langOf(context), 'actionErrors.guestRateLimited') });
        }
      }

      const id = randomUUID();
      await db.insert(user).values({
        id,
        name: input.name.trim(),
        email: `guest-${id}@bypass.local`,
        emailVerified: false,
        role: 'user',
        isGuest: true,
        createdFromIp: ip,
      });

      context.cookies.set('guest_id', id, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: import.meta.env.PROD,
        maxAge: 60 * 60 * 24 * 365,
      });

      return { id, name: input.name.trim() };
    },
  }),

  toggleFeatureVote: defineAction({
    input: z.object({ featureId: z.string() }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);

      const [feature] = await db.select().from(features).where(eq(features.id, input.featureId)).limit(1);
      if (!feature) {
        throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.featureNotFound') });
      }

      const [existingVote] = await db
        .select()
        .from(featureVotes)
        .where(and(eq(featureVotes.featureId, input.featureId), eq(featureVotes.userId, sessionUser.id)))
        .limit(1);

      if (existingVote) {
        await db.delete(featureVotes).where(eq(featureVotes.id, existingVote.id));
      } else {
        if (feature.status === 'done' || feature.status === 'archived') {
          throw new ActionError({ code: 'BAD_REQUEST', message: t(langOf(context), 'actionErrors.featureNotOpen') });
        }

        const settings = await getSettings(context);
        const [{ used }] = await db
          .select({ used: sql<number>`count(*)::int` })
          .from(featureVotes)
          .innerJoin(features, eq(featureVotes.featureId, features.id))
          .where(and(eq(features.toolId, feature.toolId), eq(featureVotes.userId, sessionUser.id)));

        if (used >= settings.featureVoteBudget) {
          throw new ActionError({
            code: 'BAD_REQUEST',
            message: t(langOf(context), 'featureBoard.toastBudgetExceeded', { budget: settings.featureVoteBudget }),
          });
        }

        await db.insert(featureVotes).values({ id: randomUUID(), featureId: input.featureId, userId: sessionUser.id });
      }

      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(featureVotes)
        .where(eq(featureVotes.featureId, input.featureId));

      return { voted: !existingVote, count };
    },
  }),

  toggleToolVote: defineAction({
    input: z.object({ toolId: z.string() }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);

      const [tool] = await db.select().from(tools).where(eq(tools.id, input.toolId)).limit(1);
      if (!tool) {
        throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.toolNotFound') });
      }
      if (tool.status === 'existing') {
        throw new ActionError({ code: 'BAD_REQUEST', message: t(langOf(context), 'actionErrors.onlySuggestedVote') });
      }

      const [existingVote] = await db
        .select()
        .from(toolVotes)
        .where(and(eq(toolVotes.toolId, input.toolId), eq(toolVotes.userId, sessionUser.id)))
        .limit(1);

      if (existingVote) {
        await db.delete(toolVotes).where(eq(toolVotes.id, existingVote.id));
      } else {
        const settings = await getSettings(context);
        const [{ used }] = await db
          .select({ used: sql<number>`count(*)::int` })
          .from(toolVotes)
          .where(eq(toolVotes.userId, sessionUser.id));

        if (used >= settings.toolVoteBudget) {
          throw new ActionError({
            code: 'BAD_REQUEST',
            message: t(langOf(context), 'toolBoard.toastBudgetExceeded', { budget: settings.toolVoteBudget }),
          });
        }

        await db.insert(toolVotes).values({ id: randomUUID(), toolId: input.toolId, userId: sessionUser.id });
      }

      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(toolVotes)
        .where(eq(toolVotes.toolId, input.toolId));

      return { voted: !existingVote, count };
    },
  }),

  proposeFeature: defineAction({
    input: z.object({
      toolId: z.string(),
      title: z.string().min(3).max(120),
      description: z.string().min(3).max(1000),
    }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);

      const [tool] = await db.select().from(tools).where(eq(tools.id, input.toolId)).limit(1);
      if (!tool) {
        throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.toolNotFound') });
      }

      const id = randomUUID();
      await db.insert(features).values({
        id,
        toolId: input.toolId,
        title: input.title,
        description: input.description,
        createdBy: sessionUser.id,
      });

      return { id };
    },
  }),

  listComments: defineAction({
    input: z.object({ entityType: z.enum(['feature', 'tool']), entityId: z.string() }),
    handler: async (input) => {
      const rows = await db
        .select({
          id: comments.id,
          body: comments.body,
          createdAt: comments.createdAt,
          userId: comments.userId,
          authorName: user.name,
        })
        .from(comments)
        .innerJoin(user, eq(comments.userId, user.id))
        .where(and(eq(comments.entityType, input.entityType), eq(comments.entityId, input.entityId)))
        .orderBy(comments.createdAt);
      return rows;
    },
  }),

  addComment: defineAction({
    input: z.object({
      entityType: z.enum(['feature', 'tool']),
      entityId: z.string(),
      body: z.string().min(1).max(1000),
    }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);
      const id = randomUUID();
      await db.insert(comments).values({
        id,
        entityType: input.entityType,
        entityId: input.entityId,
        userId: sessionUser.id,
        body: input.body.trim(),
      });
      await notifyNewComment(input.entityType, input.entityId, sessionUser.id);
      const [author] = await db.select({ name: user.name }).from(user).where(eq(user.id, sessionUser.id)).limit(1);
      return { id, authorName: author?.name ?? '' };
    },
  }),

  deleteComment: defineAction({
    input: z.object({ commentId: z.string() }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);
      const [comment] = await db.select().from(comments).where(eq(comments.id, input.commentId)).limit(1);
      if (!comment) {
        throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.commentNotFound') });
      }
      const isOwner = comment.userId === sessionUser.id;
      const isAdminUser = sessionUser.role === 'admin' || sessionUser.role === 'super_admin';
      if (!isOwner && !isAdminUser) {
        throw new ActionError({ code: 'FORBIDDEN', message: t(langOf(context), 'actionErrors.cannotDeleteComment') });
      }
      await db.delete(comments).where(eq(comments.id, input.commentId));
      return { ok: true };
    },
  }),

  listNotifications: defineAction({
    handler: async (_input, context) => {
      const sessionUser = requireUser(context);
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, sessionUser.id))
        .orderBy(desc(notifications.createdAt))
        .limit(30);
      return rows;
    },
  }),

  markNotificationsRead: defineAction({
    input: z.object({ ids: z.array(z.string()).optional() }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);
      const whereClause =
        input.ids && input.ids.length > 0
          ? and(eq(notifications.userId, sessionUser.id), inArray(notifications.id, input.ids))
          : eq(notifications.userId, sessionUser.id);
      await db.update(notifications).set({ read: true }).where(whereClause);
      return { ok: true };
    },
  }),

  mergeGuestIdentity: defineAction({
    handler: async (_input, context) => {
      const sessionUser = requireUser(context);
      const guestId = context.cookies.get('guest_id')?.value;
      if (!guestId || guestId === sessionUser.id) {
        return { merged: false };
      }

      const [guest] = await db.select().from(user).where(eq(user.id, guestId)).limit(1);
      if (!guest || !guest.isGuest) {
        context.cookies.delete('guest_id', { path: '/' });
        return { merged: false };
      }

      await db.transaction(async (tx) => {
        // Borra votos del guest que colisionarían con votos que el usuario real ya tenga
        // (el índice único feature/tool + user no permite duplicados).
        await tx.execute(sql`
          delete from ${featureVotes}
          where user_id = ${guestId}
            and feature_id in (select feature_id from ${featureVotes} where user_id = ${sessionUser.id})
        `);
        await tx.execute(sql`
          delete from ${toolVotes}
          where user_id = ${guestId}
            and tool_id in (select tool_id from ${toolVotes} where user_id = ${sessionUser.id})
        `);

        await tx.update(featureVotes).set({ userId: sessionUser.id }).where(eq(featureVotes.userId, guestId));
        await tx.update(toolVotes).set({ userId: sessionUser.id }).where(eq(toolVotes.userId, guestId));
        await tx.update(features).set({ createdBy: sessionUser.id }).where(eq(features.createdBy, guestId));
        await tx.update(tools).set({ createdBy: sessionUser.id }).where(eq(tools.createdBy, guestId));
        await tx.delete(user).where(eq(user.id, guestId));
      });

      context.cookies.delete('guest_id', { path: '/' });
      return { merged: true };
    },
  }),

  proposeTool: defineAction({
    input: z.object({
      name: z.string().min(2).max(80),
      description: z.string().min(3).max(1000),
    }),
    handler: async (input, context) => {
      const sessionUser = requireUser(context);

      const id = randomUUID();
      await db.insert(tools).values({
        id,
        name: input.name,
        description: input.description,
        status: 'suggested',
        createdBy: sessionUser.id,
      });

      return { id };
    },
  }),

  admin: {
    updateSettings: defineAction({
      input: z.object({
        authPasswordEnabled: z.boolean(),
        authMagicLinkEnabled: z.boolean(),
        authDomainRestrictEnabled: z.boolean(),
        bypassAuthEnabled: z.boolean(),
        allowedDomains: z.array(z.string()),
        featureVoteBudget: z.number().int().min(1).max(1000),
        toolVoteBudget: z.number().int().min(1).max(1000),
      }),
      handler: async (input, context) => {
        requireSuperAdmin(context);
        await db
          .insert(appSettings)
          .values({ id: 1, ...input, updatedAt: new Date() })
          .onConflictDoUpdate({ target: appSettings.id, set: { ...input, updatedAt: new Date() } });
        return { ok: true };
      },
    }),

    deleteTool: defineAction({
      input: z.object({ toolId: z.string() }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db.delete(tools).where(eq(tools.id, input.toolId));
        return { ok: true };
      },
    }),

    deleteFeature: defineAction({
      input: z.object({ featureId: z.string() }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db.delete(features).where(eq(features.id, input.featureId));
        return { ok: true };
      },
    }),

    setFeatureStatus: defineAction({
      input: z.object({
        featureId: z.string(),
        status: z.enum(['open', 'in_development', 'done', 'archived']),
      }),
      handler: async (input, context) => {
        const sessionUser = requireAdmin(context);
        const [feature] = await db.select().from(features).where(eq(features.id, input.featureId)).limit(1);
        if (!feature) {
          throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.featureNotFound') });
        }
        await db
          .update(features)
          .set({ status: input.status, updatedAt: new Date() })
          .where(eq(features.id, input.featureId));
        if (input.status === 'in_development' || input.status === 'done') {
          await notifyStatusChange('feature', feature, feature.title, input.status, sessionUser.id);
        }
        return { ok: true };
      },
    }),

    setFeatureDifficulty: defineAction({
      input: z.object({
        featureId: z.string(),
        difficulty: z.enum(['simple', 'media', 'compleja']).nullable(),
      }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db.update(features).set({ difficulty: input.difficulty }).where(eq(features.id, input.featureId));
        return { ok: true };
      },
    }),

    setFeatureNote: defineAction({
      input: z.object({
        featureId: z.string(),
        progressNote: z.string().max(200).nullable(),
      }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db.update(features).set({ progressNote: input.progressNote }).where(eq(features.id, input.featureId));
        return { ok: true };
      },
    }),

    bulkSetFeatureStatus: defineAction({
      input: z.object({
        featureIds: z.array(z.string()).min(1),
        status: z.enum(['open', 'in_development', 'done', 'archived']),
      }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db
          .update(features)
          .set({ status: input.status, updatedAt: new Date() })
          .where(inArray(features.id, input.featureIds));
        return { ok: true };
      },
    }),

    createTool: defineAction({
      input: z.object({
        name: z.string().min(2).max(80),
        description: z.string().min(3).max(1000),
      }),
      handler: async (input, context) => {
        const sessionUser = requireAdmin(context);
        const id = randomUUID();
        await db.insert(tools).values({
          id,
          name: input.name,
          description: input.description,
          status: 'existing',
          createdBy: sessionUser.id,
        });
        return { id };
      },
    }),

    promoteTool: defineAction({
      input: z.object({ toolId: z.string() }),
      handler: async (input, context) => {
        const sessionUser = requireAdmin(context);
        const [tool] = await db.select().from(tools).where(eq(tools.id, input.toolId)).limit(1);
        if (!tool) {
          throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.toolNotFound') });
        }
        await db.update(tools).set({ status: 'existing', updatedAt: new Date() }).where(eq(tools.id, input.toolId));
        await notifyStatusChange('tool', tool, tool.name, 'existing', sessionUser.id);
        return { ok: true };
      },
    }),

    setToolStage: defineAction({
      input: z.object({
        toolId: z.string(),
        status: z.enum(['suggested', 'in_development', 'existing']),
      }),
      handler: async (input, context) => {
        const sessionUser = requireAdmin(context);
        const [tool] = await db.select().from(tools).where(eq(tools.id, input.toolId)).limit(1);
        if (!tool) {
          throw new ActionError({ code: 'NOT_FOUND', message: t(langOf(context), 'actionErrors.toolNotFound') });
        }
        await db
          .update(tools)
          .set({ status: input.status, updatedAt: new Date() })
          .where(eq(tools.id, input.toolId));
        if (input.status === 'in_development' || input.status === 'existing') {
          await notifyStatusChange('tool', tool, tool.name, input.status, sessionUser.id);
        }
        return { ok: true };
      },
    }),

    setToolDifficulty: defineAction({
      input: z.object({
        toolId: z.string(),
        difficulty: z.enum(['simple', 'media', 'compleja']).nullable(),
      }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db.update(tools).set({ difficulty: input.difficulty }).where(eq(tools.id, input.toolId));
        return { ok: true };
      },
    }),

    setToolNote: defineAction({
      input: z.object({
        toolId: z.string(),
        progressNote: z.string().max(200).nullable(),
      }),
      handler: async (input, context) => {
        requireAdmin(context);
        await db.update(tools).set({ progressNote: input.progressNote }).where(eq(tools.id, input.toolId));
        return { ok: true };
      },
    }),

    setUserRole: defineAction({
      input: z.object({
        userId: z.string(),
        role: z.enum(['super_admin', 'admin', 'user']),
      }),
      handler: async (input, context) => {
        requireSuperAdmin(context);
        const [target] = await db.select().from(user).where(eq(user.id, input.userId)).limit(1);
        if (target?.isGuest) {
          throw new ActionError({ code: 'FORBIDDEN', message: t(langOf(context), 'actionErrors.cannotPromoteGuest') });
        }
        await db.update(user).set({ role: input.role }).where(eq(user.id, input.userId));
        return { ok: true };
      },
    }),

    purgeGuests: defineAction({
      handler: async (_input, context) => {
        requireSuperAdmin(context);
        await db.delete(user).where(eq(user.isGuest, true));
        return { ok: true };
      },
    }),
  },
};
