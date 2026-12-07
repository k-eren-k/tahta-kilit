import { randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { DuplicateKeyError } from '../db/errors.js';
import { hashPassword, temporaryPassword } from '../auth/security.js';
import { writeAudit } from '../audit.js';
import { text, username } from '../validate.js';

function boardIds(value) {
  if (!Array.isArray(value)) throw new ApiError(400, 'validation');
  return [...new Set(value.map((id) => text(id, { max: 100 })))];
}

function describeTeacher(teacher) {
  return {
    id: teacher.id,
    fullName: teacher.fullName,
    username: teacher.username,
    disabled: teacher.disabled,
    mustChangePassword: teacher.mustChangePassword,
    allowedBoardIds: Array.isArray(teacher.allowedBoardIds) ? teacher.allowedBoardIds : [],
  };
}

async function findTeacher(ctx) {
  const teacher = await ctx.db.teachers.findOne({ id: ctx.params.id });
  if (!teacher) throw new ApiError(404, 'not_found');
  return teacher;
}

function audit(ctx, action, teacher) {
  return writeAudit(ctx.db, ctx.now(), { actor: `admin:${ctx.user.id}`, action, meta: { teacher: teacher.username } });
}

async function list(ctx) {
  const teachers = await ctx.db.teachers.find({}, { sort: { fullName: 1 } });
  return { teachers: teachers.map(describeTeacher) };
}

async function create(ctx) {
  const plain = temporaryPassword();
  const teacher = {
    id: randomUUID(),
    schoolId: ctx.school.id,
    fullName: text(ctx.body.fullName, { max: 100 }),
    username: username(ctx.body.username),
    passwordHash: hashPassword(plain),
    disabled: false,
    mustChangePassword: true,
    allowedBoardIds: ctx.body.allowedBoardIds !== undefined ? boardIds(ctx.body.allowedBoardIds) : [],
  };
  try {
    await ctx.db.teachers.insert(teacher);
  } catch (error) {
    if (error instanceof DuplicateKeyError) throw new ApiError(409, 'conflict');
    throw error;
  }
  await audit(ctx, 'teacher_created', teacher);
  return { teacher: describeTeacher(teacher), temporaryPassword: plain };
}

async function update(ctx) {
  const teacher = await findTeacher(ctx);
  const changes = {};
  if (ctx.body.fullName !== undefined) changes.fullName = text(ctx.body.fullName, { max: 100 });
  if (ctx.body.disabled !== undefined) changes.disabled = Boolean(ctx.body.disabled);
  if (ctx.body.allowedBoardIds !== undefined) changes.allowedBoardIds = boardIds(ctx.body.allowedBoardIds);
  const updated = { ...teacher, ...changes };
  if (Object.keys(changes).length) await ctx.db.teachers.update({ id: teacher.id }, { $set: changes });
  if (updated.disabled) await ctx.db.refreshTokens.delete({ userId: teacher.id });
  await audit(ctx, 'teacher_updated', updated);
  return { teacher: describeTeacher(updated) };
}

async function remove(ctx) {
  const teacher = await findTeacher(ctx);
  await ctx.db.teachers.delete({ id: teacher.id });
  await ctx.db.refreshTokens.delete({ userId: teacher.id });
  await audit(ctx, 'teacher_deleted', teacher);
  return { ok: true };
}

async function resetPassword(ctx) {
  const teacher = await findTeacher(ctx);
  const plain = temporaryPassword();
  await ctx.db.teachers.update({ id: teacher.id }, { $set: { passwordHash: hashPassword(plain), mustChangePassword: true } });
  await ctx.db.refreshTokens.delete({ userId: teacher.id });
  await audit(ctx, 'teacher_password_reset', teacher);
  return { temporaryPassword: plain };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/teachers', list, admin);
  router.add('POST', '/v1/admin/teachers', create, admin);
  router.add('PATCH', '/v1/admin/teachers/:id', update, admin);
  router.add('DELETE', '/v1/admin/teachers/:id', remove, admin);
  router.add('POST', '/v1/admin/teachers/:id/reset-password', resetPassword, admin);
}
