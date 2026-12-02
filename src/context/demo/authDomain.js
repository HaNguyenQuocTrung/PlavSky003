const accountRoles = ["Student", "Teacher", "Parent", "Admin"];

export const createAccountId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `acct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const getTeacherRegistrationCodes = (state) =>
  Array.isArray(state.teacherRegistrationCodes)
    ? state.teacherRegistrationCodes
    : [];

export const getAccountRegistry = (state) => getStoredAccounts(state);

export const isAuthenticatedAdmin = (state) =>
  state.authenticated === true && state.profile.role === "Admin";

function registrationCodeStatus(code, now = Date.now()) {
  if (code.status === "revoked") return "Revoked";
  if (new Date(`${code.expiresOn}T23:59:59`).getTime() < now)
    return "Expired";
  if (code.usageCount >= code.maxUses) return "Exhausted";
  return "Active";
}

function makeRegistrationCode(existingCodes) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const bytes = new Uint8Array(12);
    if (globalThis.crypto?.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1)
        bytes[index] = Math.floor(Math.random() * 256);
    }
    const value = Array.from(bytes, (byte) => alphabet[byte % alphabet.length])
      .join("")
      .match(/.{1,4}/g)
      .join("-");
    const code = `PPTE-${value}`;
    if (!existingCodes.some((item) => item.code === code)) return code;
  }
  return null;
}

export function snapshotAccount(state) {
  const profile = { ...state.profile };
  if (typeof profile.id !== "string" || !profile.id.trim())
    profile.id = createAccountId();
  const role = profile.role || "Student";
  profile.role = role;
  return {
    email: profile.email.trim().toLowerCase(),
    role,
    profile,
    status: state.accountStatus === "suspended" ? "suspended" : "active",
    registeredAt: state.registeredAt || null,
    progress: state.progress,
    xp: state.xp,
    history: state.history,
    quizResults: state.quizResults,
    quizAttempts: state.quizAttempts || [],
    preferences: state.preferences,
  };
}

export function getStoredAccounts(state) {
  const accounts = Array.isArray(state.accounts)
    ? state.accounts.filter(
        (account) =>
          account &&
          typeof account.email === "string" &&
          account.email.trim() &&
          account.profile &&
          typeof account.profile === "object" &&
          !Array.isArray(account.profile) &&
          account.profile.email?.trim().toLowerCase() ===
            account.email.trim().toLowerCase() &&
          account.role === account.profile.role &&
          accountRoles.includes(account.role),
      ).map((account) =>
        typeof account.profile.id === "string" && account.profile.id.trim()
          ? account
          : {
              ...account,
              profile: { ...account.profile, id: createAccountId() },
            },
      )
    : [];
  if (state.authenticated === false) return accounts;
  const current = snapshotAccount(state);
  if (!current.email || !accountRoles.includes(current.role)) return accounts;
  const currentIndex = accounts.findIndex(
    (account) => account.email === current.email,
  );
  if (currentIndex < 0) return [...accounts, current];
  return accounts.map((account, index) =>
    index === currentIndex
      ? {
          ...current,
          status: account.status === "suspended" ? "suspended" : current.status,
          registeredAt: account.registeredAt || current.registeredAt,
        }
      : account,
  );
}

export function saveAccountSnapshot(accounts, snapshot) {
  const next = accounts.filter((account) => account.email !== snapshot.email);
  return [...next, snapshot];
}

export function getStudentSequence(state) {
  const savedSequence = Number.isSafeInteger(state.studentSequence)
    ? state.studentSequence
    : 0;
  const match = /^PPSE\d{2}(\d{4})$/.exec(state.profile.studentId || "");
  return Math.max(savedSequence, match ? Number(match[1]) : 0);
}

export function createStudentId(enrollmentYear, sequence) {
  if (sequence > 9999) return null;
  return `PPSE${String(enrollmentYear).slice(-2)}${String(sequence).padStart(4, "0")}`;
}

export function createAuthActions({ state, setState, persistenceStatus }) {
  const withAdminActivity = (current, action, recordId, summary) => ({
    ...current,
    adminActivity: [
      {
        id: globalThis.crypto?.randomUUID?.() || `admin-action-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        action,
        recordType: "registration_code",
        recordId,
        summary,
        actorEmail: state.profile.email.trim().toLowerCase(),
        actorName: state.profile.name || state.profile.email,
        timestamp: new Date().toISOString(),
      },
      ...(Array.isArray(current.adminActivity) ? current.adminActivity : []),
    ].slice(0, 500),
  });
  const hasDemoAdmin = () =>
    getAccountRegistry(state).some((account) => account.role === "Admin");

  const bootstrapDemoAdmin = ({ name, email }) => {
    if (persistenceStatus !== "ready")
      return { error: "Demo data is still loading. Please try again." };
    if (hasDemoAdmin())
      return { error: "A Demo Admin has already been initialized." };
    const normalizedEmail = email.trim().toLowerCase();
    if (
      !name.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    )
      return { error: "Enter a name and a valid email address." };
    if (getAccountRegistry(state).some((item) => item.email === normalizedEmail))
      return { error: "This email already belongs to a demo account." };
    const profile = {
      id: createAccountId(),
      name: name.trim(),
      email: normalizedEmail,
      role: "Admin",
    };
    const adminState = {
      ...state,
      profile,
      accountStatus: "active",
      registeredAt: new Date().toISOString(),
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      quizAttempts: [],
      preferences: { compact: false, reminders: true },
      authenticated: true,
    };
    const account = snapshotAccount(adminState);
    setState((current) => {
      const currentAccounts = getAccountRegistry(current);
      if (
        currentAccounts.some((item) => item.role === "Admin") ||
        currentAccounts.some((item) => item.email === normalizedEmail)
      )
        return current;
      return {
        ...current,
        profile,
        accountStatus: "active",
        registeredAt: account.registeredAt,
        progress: {},
        xp: 0,
        history: [],
        quizResults: {},
        quizAttempts: [],
        preferences: adminState.preferences,
        authenticated: true,
        accounts: saveAccountSnapshot(currentAccounts, account),
      };
    });
    return { success: true };
  };

  const createTeacherRegistrationCode = ({ expiresOn, maxUses }) => {
    if (state.profile.role !== "Admin" || !state.authenticated)
      return { error: "Only an authenticated Demo Admin can create codes." };
    const expiry = new Date(`${expiresOn}T23:59:59`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) ||
      Number.isNaN(expiry.getTime()) ||
      expiry.getTime() < Date.now()
    )
      return { error: "Choose a valid expiration date that is not in the past." };
    if (!Number.isSafeInteger(maxUses) || maxUses < 1)
      return { error: "Maximum uses must be a positive whole number." };
    const currentCodes = getTeacherRegistrationCodes(state);
    const code = makeRegistrationCode(currentCodes);
    if (!code)
      return { error: "A unique code could not be generated. Try again." };
    const record = {
      id: code,
      code,
      createdAt: new Date().toISOString(),
      expiresOn,
      maxUses,
      usageCount: 0,
      status: "active",
      usages: [],
    };
    setState((current) => withAdminActivity({
      ...current,
      teacherRegistrationCodes: [...getTeacherRegistrationCodes(current), record],
    }, "registration_code_created", record.id, `Created Teacher Registration Code ${record.code}`));
    return { success: true, code };
  };

  const revokeTeacherRegistrationCode = (codeId) => {
    if (state.profile.role !== "Admin" || !state.authenticated)
      return { error: "Only an authenticated Demo Admin can revoke codes." };
    const code = getTeacherRegistrationCodes(state).find(
      (item) => item.id === codeId,
    );
    if (!code || registrationCodeStatus(code) !== "Active")
      return { error: "Only active registration codes can be revoked." };
    setState((current) => withAdminActivity({
      ...current,
      teacherRegistrationCodes: getTeacherRegistrationCodes(current).map(
        (item) => item.id === codeId ? { ...item, status: "revoked" } : item,
      ),
    }, "registration_code_revoked", codeId, `Revoked Teacher Registration Code ${code.code}`));
    return { success: true };
  };

  const registerTeacherAccount = (profile, registrationCode) => {
    const email = profile.email.trim().toLowerCase();
    if (getAccountRegistry(state).some((account) => account.email === email))
      return { error: "An account already uses this email address." };
    const normalizedCode = registrationCode.trim().toUpperCase();
    const code = getTeacherRegistrationCodes(state).find(
      (item) => item.code === normalizedCode,
    );
    if (!code) return { error: "This Teacher Registration Code is invalid." };
    const status = registrationCodeStatus(code);
    if (status !== "Active")
      return { error: `This Teacher Registration Code is ${status.toLowerCase()}.` };

    const teacherProfile = { ...profile, id: createAccountId(), email, role: "Teacher" };
    const teacherState = {
      ...state,
      profile: teacherProfile,
      accountStatus: "active",
      registeredAt: new Date().toISOString(),
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      quizAttempts: [],
      preferences: { compact: false, reminders: true },
    };
    const account = snapshotAccount(teacherState);
    setState((current) => {
      const accounts = getAccountRegistry(current);
      const latestCode = getTeacherRegistrationCodes(current).find(
        (item) => item.code === normalizedCode,
      );
      if (
        accounts.some((item) => item.email === email) ||
        !latestCode ||
        registrationCodeStatus(latestCode) !== "Active"
      )
        return current;
      const usedCode = {
        ...latestCode,
        usageCount: latestCode.usageCount + 1,
        usages: [
          ...latestCode.usages,
          { email, usedAt: new Date().toISOString() },
        ],
      };
      return {
        ...current,
        profile: teacherProfile,
        accountStatus: "active",
        registeredAt: account.registeredAt,
        progress: {},
        xp: 0,
        history: [],
        quizResults: {},
        quizAttempts: [],
        preferences: teacherState.preferences,
        authenticated: true,
        accounts: saveAccountSnapshot(accounts, account),
        teacherRegistrationCodes: getTeacherRegistrationCodes(current).map(
          (item) => item.id === latestCode.id ? usedCode : item,
        ),
      };
    });
    return { success: true };
  };
  return { hasDemoAdmin, bootstrapDemoAdmin, createTeacherRegistrationCode, revokeTeacherRegistrationCode, registerTeacherAccount };
}
