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

const GoalsContext = createContext();
const blank = [];

export function GoalsProvider({ children }) {
  const { state: demoState } = useDemo();
  const accountKey = demoState.authenticated === true
    ? String(demoState.profile.id || demoState.profile.email || "anonymous").trim().toLowerCase()
    : "signed-out";
  const storageKey = `plavsky-goals:${accountKey}`;
  const [goals, setGoalsValue] = useState(blank);
  const [persistenceStatus, setPersistenceStatus] = useState("initializing");
  const [persistenceError, setPersistenceError] = useState(null);
  const [loadedStorageKey, setLoadedStorageKey] = useState(null);
  const persistenceStatusRef = useRef("initializing");
  const initializedStorageKey = useRef(null);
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
    if (initializedStorageKey.current === storageKey) return;
    initializedStorageKey.current = storageKey;
    persistenceStatusRef.current = "initializing";
    setPersistenceStatus("initializing");
    setPersistenceError(null);
    setLoadedStorageKey(null);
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
  }, [storageKey]);

  useEffect(() => {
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

  const addGoal = (goal) => {
    const newGoal = {
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      completedAt: null,
      ...goal,
    };
    setGoals((g) => [newGoal, ...g]);
  };

  const updateGoal = (id, updates) =>
    setGoals((g) =>
      g.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    );

  const deleteGoal = (id) =>
    setGoals((g) => g.filter((item) => item.id !== id));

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

  const value = useMemo(
    () => ({
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      clearGoals,
      persistenceStatus,
      persistenceError,
    }),
    [goals, persistenceStatus, persistenceError, clearGoals],
  );

  return (
    <GoalsContext.Provider value={value}>{children}</GoalsContext.Provider>
  );
}

export const useGoals = () => useContext(GoalsContext);
