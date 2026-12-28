const STUDENT_KEY = "plavsky-demo";
const GOALS_KEY = "plavsky-goals";
const STUDENT_DEFAULTS = {
  profile: { name: "Alex Morgan", email: "alex@plavsky.demo" },
  progress: {},
  xp: 0,
  history: [],
  quizResults: {},
  quizAttempts: [],
  preferences: { compact: false, reminders: true },
};

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function result(status, data = null, error = null) {
  return { status, data, error };
}

function failure(code, message) {
  return result("error", null, { code, message });
}

function isValidCalendarDate(year, month, day) {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isIsoDateString(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  ) {
    return false;
  }

  const date = new Date(value);
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return (
    !Number.isNaN(date.getTime()) &&
    isValidCalendarDate(year, month, day)
  );
}

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  return isValidCalendarDate(year, month, day);
}

function withDefault(object, defaults, key) {
  return hasOwn(object, key) ? object[key] : defaults?.[key];
}

function validateStudentData(value, defaults) {
  if (!isRecord(value)) return null;

  const sourceProfile = withDefault(value, defaults, "profile");
  if (sourceProfile !== undefined && !isRecord(sourceProfile)) return null;

  const profileDefaults = isRecord(defaults?.profile) ? defaults.profile : {};
  const profileSource = isRecord(sourceProfile) ? sourceProfile : {};
  const profile = { ...profileDefaults, ...profileSource };
  for (const key of ["name", "email"]) {
    if (
      hasOwn(profileSource, key) &&
      typeof profileSource[key] !== "string"
    ) {
      return null;
    }
    if (!hasOwn(profileSource, key) && hasOwn(profileDefaults, key)) {
      if (typeof profileDefaults[key] !== "string") return null;
    }
  }

  const progress = withDefault(value, defaults, "progress");
  if (progress !== undefined) {
    if (!isRecord(progress)) return null;
    for (const lessons of Object.values(progress)) {
      if (
        !Array.isArray(lessons) ||
        lessons.some((lessonId) => typeof lessonId !== "string")
      ) {
        return null;
      }
    }
  }

  const xp = withDefault(value, defaults, "xp");
  if (xp !== undefined && (typeof xp !== "number" || !Number.isFinite(xp))) {
    return null;
  }

  const history = withDefault(value, defaults, "history");
  if (
    history !== undefined &&
    (!Array.isArray(history) ||
      history.some(
        (record) =>
          !isRecord(record) ||
          typeof record.id !== "number" ||
          !Number.isFinite(record.id) ||
          typeof record.label !== "string" ||
          typeof record.detail !== "string" ||
          typeof record.date !== "string",
      ))
  ) {
    return null;
  }

  const quizResults = withDefault(value, defaults, "quizResults");
  if (quizResults !== undefined) {
    if (!isRecord(quizResults)) return null;
    for (const quiz of Object.values(quizResults)) {
      if (
        !isRecord(quiz) ||
        typeof quiz.score !== "number" ||
        !Number.isFinite(quiz.score) ||
        typeof quiz.total !== "number" ||
        !Number.isFinite(quiz.total) ||
        typeof quiz.date !== "string"
      ) {
        return null;
      }
    }
  }

  const quizAttempts = withDefault(value, defaults, "quizAttempts");
  if (quizAttempts !== undefined && (!Array.isArray(quizAttempts) || quizAttempts.some((attempt) =>
    !isRecord(attempt) || typeof attempt.quizId !== "string" || typeof attempt.createdAt !== "string" ||
    !isRecord(attempt.answers) || !isRecord(attempt.grade) ||
    typeof attempt.grade.earned !== "number" || !Number.isFinite(attempt.grade.earned) ||
    typeof attempt.grade.possible !== "number" || !Number.isFinite(attempt.grade.possible)
  ))) return null;

  const sourcePreferences = withDefault(value, defaults, "preferences");
  if (
    sourcePreferences !== undefined &&
    !isRecord(sourcePreferences)
  ) {
    return null;
  }

  const preferencesDefaults = isRecord(defaults?.preferences)
    ? defaults.preferences
    : {};
  const preferencesSource = isRecord(sourcePreferences)
    ? sourcePreferences
    : {};
  const preferences = { ...preferencesDefaults, ...preferencesSource };
  for (const key of ["compact", "reminders"]) {
    if (
      hasOwn(preferencesSource, key) &&
      typeof preferencesSource[key] !== "boolean"
    ) {
      return null;
    }
    if (!hasOwn(preferencesSource, key) && hasOwn(preferencesDefaults, key)) {
      if (typeof preferencesDefaults[key] !== "boolean") return null;
    }
  }

  return {
    ...(defaults || {}),
    ...value,
    ...(sourceProfile === undefined ? {} : { profile }),
    ...(progress === undefined ? {} : { progress }),
    ...(xp === undefined ? {} : { xp }),
    ...(history === undefined ? {} : { history }),
    ...(quizResults === undefined ? {} : { quizResults }),
    ...(quizAttempts === undefined ? {} : { quizAttempts }),
    ...(sourcePreferences === undefined ? {} : { preferences }),
  };
}

function validateGoals(value) {
  if (!Array.isArray(value)) return null;

  const validatedGoals = [];
  for (const goal of value) {
    if (
      !isRecord(goal) ||
      typeof goal.id !== "string" ||
      goal.id.trim().length === 0 ||
      typeof goal.title !== "string" ||
      goal.title.trim().length === 0 ||
      (goal.type !== "path" &&
        goal.type !== "lessons" &&
        goal.type !== "quiz") ||
      typeof goal.targetPathId !== "string" ||
      (goal.type === "path" && goal.targetPathId.trim().length === 0) ||
      (hasOwn(goal, "targetCount") &&
        (typeof goal.targetCount !== "number" ||
          !Number.isFinite(goal.targetCount))) ||
      (goal.type !== "path" &&
        (!hasOwn(goal, "targetCount") || goal.targetCount < 1)) ||
      (hasOwn(goal, "description") &&
        typeof goal.description !== "string") ||
      (hasOwn(goal, "deadline") &&
        goal.deadline !== "" &&
        !isCalendarDate(goal.deadline)) ||
      !isIsoDateString(goal.createdAt)
    ) {
      return null;
    }

    validatedGoals.push({
      ...goal,
      description: hasOwn(goal, "description") ? goal.description : "",
      targetCount: hasOwn(goal, "targetCount") ? goal.targetCount : 4,
      deadline: hasOwn(goal, "deadline") ? goal.deadline : "",
    });
  }

  return validatedGoals;
}

function getStorage() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) throw new Error("localStorage is unavailable");
    return { storage };
  } catch {
    return {
      error: {
        code: "STORAGE_UNAVAILABLE",
        message: "Browser storage is unavailable.",
      },
    };
  }
}

function readStoredValue(key, validate) {
  const { storage, error } = getStorage();
  if (error) return failure(error.code, error.message);

  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return failure(
      "STORAGE_UNAVAILABLE",
      "Browser storage could not be read.",
    );
  }
  if (raw === null) return result("missing");

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return failure("MALFORMED_JSON", "Stored data is not valid JSON.");
  }

  const data = validate(parsed);
  if (data === null) {
    return failure(
      key === STUDENT_KEY ? "INVALID_STUDENT_DATA" : "INVALID_GOALS_DATA",
      "Stored data does not match the expected structure.",
    );
  }
  return result("found", data);
}

function writeStoredValue(key, value, validate) {
  const data = validate(value);
  if (data === null) {
    return failure(
      key === STUDENT_KEY ? "INVALID_STUDENT_DATA" : "INVALID_GOALS_DATA",
      "Data does not match the expected structure.",
    );
  }

  let serialized;
  try {
    serialized = JSON.stringify(data);
    if (typeof serialized !== "string") throw new Error("Not serializable");
  } catch {
    return failure("SERIALIZATION_FAILED", "Data could not be serialized.");
  }

  const { storage, error } = getStorage();
  if (error) return failure(error.code, error.message);

  let existing;
  try {
    existing = storage.getItem(key);
  } catch {
    return failure(
      "STORAGE_UNAVAILABLE",
      "Browser storage could not be read.",
    );
  }

  if (existing !== null) {
    let parsed;
    try {
      parsed = JSON.parse(existing);
    } catch {
      return failure(
        "MALFORMED_JSON",
        "Existing stored data is not valid JSON; it was preserved.",
      );
    }

    if (validate(parsed) === null) {
      return failure(
        key === STUDENT_KEY ? "INVALID_STUDENT_DATA" : "INVALID_GOALS_DATA",
        "Existing stored data is invalid; it was preserved.",
      );
    }
    if (existing === serialized) return result("unchanged", data);
  }

  try {
    storage.setItem(key, serialized);
  } catch {
    return failure(
      "STORAGE_WRITE_FAILED",
      "Browser storage could not save the data.",
    );
  }
  return result("written", data);
}

export function readStudentData(defaults) {
  const stored = readStoredValue(STUDENT_KEY, (value) =>
    validateStudentData(value, defaults),
  );
  if (stored.status === "missing") {
    const defaultData = validateStudentData({}, defaults);
    if (defaultData === null) {
      return failure(
        "INVALID_STUDENT_DATA",
        "Default student data does not match the expected structure.",
      );
    }
    return result("missing", defaultData);
  }
  return stored;
}

export function writeStudentData(state) {
  return writeStoredValue(STUDENT_KEY, state, (value) =>
    validateStudentData(value, STUDENT_DEFAULTS),
  );
}

export function readGoals(storageKey = GOALS_KEY) {
  return readStoredValue(storageKey, validateGoals);
}

export function writeGoals(goals, storageKey = GOALS_KEY) {
  return writeStoredValue(storageKey, goals, validateGoals);
}
