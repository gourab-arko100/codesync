import {and, eq, isNotNull, isNull} from 'drizzle-orm';
import {files, members, projects, users, type database} from '@codesync/db';

type DocumentSession = {
  user: string;
  project: string;
  file: string;
  exp: number;
  role: typeof members.$inferSelect.role;
  archived: boolean;
};

export async function assertDocumentAccess(db: ReturnType<typeof database>, session: DocumentSession) {
  if (Date.now() >= session.exp * 1000) throw new Error('Session or access changed');
  const [active] = await db.select({file: files.id})
    .from(files)
    .innerJoin(projects, eq(projects.id, files.project))
    .innerJoin(members, and(eq(members.project, projects.id), eq(members.user, session.user)))
    .innerJoin(users, eq(users.id, members.user))
    .where(and(
      eq(files.project, session.project), eq(files.id, session.file),
      isNull(files.deletedAt), isNull(files.asset), isNull(users.disabledAt),
      isNull(projects.quarantinedAt), eq(members.role, session.role),
      session.archived ? isNotNull(projects.archivedAt) : isNull(projects.archivedAt),
    ))
    .limit(1);
  if (!active || Date.now() >= session.exp * 1000) throw new Error('Session or access changed');
}
