const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
admin.initializeApp();
const bootstrapCode = defineSecret("ADMIN_BOOTSTRAP_CODE");

exports.bootstrapAdmin = onCall({ secrets: [bootstrapCode] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Сначала войдите.");
  if (!request.data?.code || request.data.code !== bootstrapCode.value())
    throw new HttpsError("permission-denied", "Неверный код администратора.");
  const user = await admin.auth().getUser(request.auth.uid);
  if (user.customClaims?.admin) return { success: true };
  const existing = await admin.auth().listUsers(2);
  if (existing.users.length > 1)
    throw new HttpsError("permission-denied", "Первичный администратор уже создан.");
  await admin.auth().setCustomUserClaims(request.auth.uid, { admin: true });
  return { success: true };
});

exports.createTeacher = onCall(async (request) => {
  if (!request.auth || request.auth.token.admin !== true)
    throw new HttpsError("permission-denied", "Только администратор может создавать преподавателей.");
  const { email, password, name } = request.data || {};
  if (typeof email !== "string" || !email.includes("@") ||
      typeof password !== "string" || password.length < 8 ||
      typeof name !== "string" || !name.trim())
    throw new HttpsError("invalid-argument", "Укажите имя, email и пароль от 8 символов.");
  const created = await admin.auth().createUser({
    email: email.trim(), password, displayName: name.trim(), emailVerified: false
  });
  await admin.auth().setCustomUserClaims(created.uid, { teacher: true });
  return { uid: created.uid, email: created.email };
});

exports.setTeacherDisabled = onCall(async (request) => {
  if (!request.auth || request.auth.token.admin !== true)
    throw new HttpsError("permission-denied", "Недостаточно прав.");
  const { uid, disabled } = request.data || {};
  if (typeof uid !== "string" || typeof disabled !== "boolean")
    throw new HttpsError("invalid-argument", "Некорректные данные.");
  await admin.auth().updateUser(uid, { disabled });
  return { success: true };
});
