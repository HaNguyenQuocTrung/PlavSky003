import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { readGoals, writeGoals } from "../services/studentRepository";
import { useDemo } from "./DemoContext";
import { migrateLegacyGoals } from "../utils/migrations";
import { paths } from "../data/learningData";
import { notificationRepository } from "../repositories/notificationRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { createGoalsRepository, toGoalUpdatePayload } from "../repositories/goalsRepository";
import { apiClient } from "../services/apiClient";

const GoalsContext = createContext();
const blank = [];
const awsGoalsRepository = createGoalsRepository(apiClient);

export function GoalsProvider({ children }) {
  const { state: demoState } = useDemo();
  const accountKey = demoState.authenticated === true
    ? String(demoState.profile.id || demoState.profile.email || "anonymous").trim().toLowerCase()
    : "signed-out";
  const storageKey = `plavsky-goals:${accountKey}`;
  const [retryKey, setRetryKey] = useState(0);
  const initializationKey = `${storageKey}:${IS_AWS_MODE ? demoState.profile.role || "unknown" : "demo"}:${retryKey}`;
  const [goals, setGoalsValue] = useState(blank);
  const [persistenceStatus, setPersistenceStatus] = useState("initializing");
  const [persistenceError, setPersistenceError] = useState(null);
  const [loadedStorageKey, setLoadedStorageKey] = useState(null);
  const persistenceStatusRef = useRef("initializing");
  const initializedStorageKey = useRef(null);
  const previousGoalStatuses = useRef(null);
  const previousAccountKey = useRef(null);
  const pendingUpdates = useRef([]);
  const skipInitialWrite = useRef(true);
  const setGoals = useCallback((update) => {
    if (persistenceStatusRef.current === "initializing") {
      pendingUpdates.current.push(update);
    } else if (
      persistenceStatusRef.current === "ready" &&
      skipInitialWrite.current
    ) {
      skipInitialWrite.current = false;
    }
    setGoalsValue(update);
  }, []);

  useEffect(() => {
    if (initializedStorageKey.current === initializationKey) return;
    initializedStorageKey.current = initializationKey;
    persistenceStatusRef.current = "initializing";
    setPersistenceStatus("initializing");
    setPersistenceError(null);
    setLoadedStorageKey(null);
    if (IS_AWS_MODE) {
      if (accountKey === "signed-out" || !["Student", "Parent"].includes(demoState.profile.role)) {
        persistenceStatusRef.current = "ready"; setGoalsValue([]); setLoadedStorageKey(storageKey); setPersistenceStatus("ready"); return;
      }
      let active = true;
      awsGoalsRepository.list().then((loaded) => {
        if (!active) return;
        persistenceStatusRef.current = "ready"; setGoalsValue(loaded); setLoadedStorageKey(storageKey); setPersistenceStatus("ready");
      }).catch((error) => {
        if (!active) return;
        persistenceStatusRef.current = "blocked"; setPersistenceError({ code: error.code || "GOALS_LOAD_FAILED", message: error.message }); setPersistenceStatus("blocked");
      });
      return () => { active = false; };
    }
    if (accountKey !== "signed-out") migrateLegacyGoals(globalThis.localStorage, accountKey);
    const result = readGoals(storageKey);
    if (result.status === "error") {
      persistenceStatusRef.current = "blocked";
      setPersistenceError(result.error);
      setPersistenceStatus("blocked");
      return;
    }

    const updates = pendingUpdates.current.splice(0);
    if (updates.length > 0) skipInitialWrite.current = false;
    persistenceStatusRef.current = "ready";
    setGoalsValue((loadedGoals) =>
      updates.reduce(
        (current, update) =>
          typeof update === "function" ? update(current) : update,
        result.status === "missing" ? blank : result.data,
      ),
    );
    setLoadedStorageKey(storageKey);
    setPersistenceStatus("ready");
  }, [storageKey, initializationKey, demoState.profile.role]);

  useEffect(() => {
    if (IS_AWS_MODE) return;
    if (persistenceStatus !== "ready" || loadedStorageKey !== storageKey) return;
    if (skipInitialWrite.current) {
      skipInitialWrite.current = false;
      return;
    }

    const result = writeGoals(goals, storageKey);
    if (result.status === "error") {
      persistenceStatusRef.current = "blocked";
      setPersistenceError(result.error);
      setPersistenceStatus("blocked");
    }
  }, [goals, persistenceStatus, storageKey, loadedStorageKey]);

  useEffect(() => {
    if (persistenceStatus !== "ready" || loadedStorageKey !== storageKey) return;
    const progressFor = (goal) => {
      if (goal.type === "path") {
        const path = paths.find((item) => item.id === goal.targetPathId);
        return path ? Math.min(100, Math.round(((demoState.progress[goal.targetPathId] || []).length / path.lessons.length) * 100)) : 0;
      }
      if (goal.type === "lessons") {
        const completed = Object.values(demoState.progress || {}).reduce((total, lessons) => total + lessons.length, 0);
        return Math.min(100, Math.round((completed / Math.max(1, goal.targetCount)) * 100));
      }
      if (goal.type === "quiz") return Math.min(100, Math.round((Object.keys(demoState.quizResults || {}).length / Math.max(1, goal.targetCount)) * 100));
      return 0;
    };
    const currentStatuses = new Map(goals.map((goal) => [goal.id, progressFor(goal) >= 100 ? "completed" : "incomplete"]));
    if (previousAccountKey.current !== accountKey || !previousGoalStatuses.current) {
      previousAccountKey.current = accountKey;
      previousGoalStatuses.current = currentStatuses;
      return;
    }
    const studentEmail = demoState.profile.email?.trim().toLowerCase();
    const parents = (demoState.parentStudentConnections || [])
      .filter((connection) => connection.studentEmail === studentEmail && connection.status === "approved")
      .map((connection) => connection.parentEmail);
    goals.filter((goal) => currentStatuses.get(goal.id) === "completed" && previousGoalStatuses.current.get(goal.id) !== "completed")
      .forEach((goal) => parents.forEach((parentEmail) => notificationRepository.createNotification({
        userId: parentEmail, role: "Parent", type: "completed",
        title: { en: "Learning goal completed", vi: "Đã hoàn thành mục tiêu học tập" },
        body: { en: `${demoState.profile.name} completed the goal “${goal.title}”.`, vi: `${demoState.profile.name} đã hoàn thành mục tiêu “${goal.title}”.` },
        route: "/parent/goals", entityId: goal.id,
      }).catch(() => {})));
    previousGoalStatuses.current = currentStatuses;
  }, [goals, persistenceStatus, loadedStorageKey, storageKey, accountKey, demoState.progress, demoState.quizResults, demoState.profile.email, demoState.profile.name, demoState.parentStudentConnections]);

  const addGoal = async (goal) => {
    const newGoal = {
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      completedAt: null,
      ...goal,
    };
    if (IS_AWS_MODE) {
      try {
        const data = await awsGoalsRepository.create({ title: newGoal.title, description: newGoal.description || "", ...(newGoal.deadline ? { deadline: newGoal.deadline } : {}), targetValue: newGoal.targetCount ?? 1, currentValue: newGoal.currentValue ?? 0, unit: newGoal.unit || "", type: newGoal.type, targetPathId: newGoal.targetPathId, targetCount: newGoal.targetCount });
        setGoals((g) => [{ ...newGoal, ...data, type: data.type || newGoal.type, targetPathId: data.targetPathId ?? newGoal.targetPathId, targetCount: data.targetCount ?? newGoal.targetCount, deadline: data.deadline || newGoal.deadline || "" }, ...g]);
        setPersistenceError(null);
        return { success: true, goal: data };
      } catch (error) {
        setPersistenceError({ code: error.code || "GOAL_CREATE_FAILED", message: error.message });
        return { error: error.message };
      }
    }
    setGoals((g) => [newGoal, ...g]);
    return { success: true, goal: newGoal };
  };

  const updateGoal = async (id, updates) => {
    if (IS_AWS_MODE) {
      try {
        const data = await awsGoalsRepository.update(id, toGoalUpdatePayload(updates));
        setGoals((g) => g.map((item) => item.id === id ? { ...item, ...data, ...updates, deadline: data.deadline ?? updates.deadline ?? item.deadline } : item));
        setPersistenceError(null);
        return { success: true, goal: data };
      } catch (error) {
        setPersistenceError({ code: error.code || "GOAL_UPDATE_FAILED", message: error.message });
        return { error: error.message };
      }
    }
    setGoals((g) =>
      g.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    );
    return { success: true };
  };

  const deleteGoal = async (id) => {
    if (IS_AWS_MODE) {
      try {
        await awsGoalsRepository.remove(id);
        setGoals((g) => g.filter((item) => item.id !== id));
        setPersistenceError(null);
        return { success: true };
      } catch (error) {
        setPersistenceError({ code: error.code || "GOAL_DELETE_FAILED", message: error.message });
        return { error: error.message };
      }
    }
    setGoals((g) => g.filter((item) => item.id !== id));
    return { success: true };
  };

  const clearGoals = useCallback(() => {
    try {
      globalThis.localStorage?.removeItem("plavsky-goals");
    } catch {
      // In-memory goals are still cleared when browser storage is unavailable.
    }
    if (persistenceStatusRef.current === "initializing") {
      pendingUpdates.current.push(() => []);
    } else if (persistenceStatusRef.current === "ready") {
      skipInitialWrite.current = false;
    }
    setGoalsValue([]);
  }, []);

  const retryGoalsLoad = useCallback(() => {
    initializedStorageKey.current = null;
    persistenceStatusRef.current = "initializing";
    setPersistenceError(null);
    setPersistenceStatus("initializing");
    setRetryKey((value) => value + 1);
  }, []);

  const value = useMemo(
    () => ({
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      clearGoals,
      persistenceStatus,
      persistenceError,
      retryGoalsLoad,
    }),
    [goals, persistenceStatus, persistenceError, clearGoals, retryGoalsLoad],
  );

  return (
    <GoalsContext.Provider value={value}>{children}</GoalsContext.Provider>
  );
}

export const useGoals = () => useContext(GoalsContext);
