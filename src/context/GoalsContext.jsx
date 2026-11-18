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

const GoalsContext = createContext();
const blank = [];

export function GoalsProvider({ children }) {
  const [goals, setGoalsValue] = useState(blank);
  const [persistenceStatus, setPersistenceStatus] = useState("initializing");
  const [persistenceError, setPersistenceError] = useState(null);
  const persistenceStatusRef = useRef("initializing");
  const initializationStarted = useRef(false);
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
    if (initializationStarted.current) return;
    initializationStarted.current = true;
    const result = readGoals();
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
    setPersistenceStatus("ready");
  }, []);

  useEffect(() => {
    if (persistenceStatus !== "ready") return;
    if (skipInitialWrite.current) {
      skipInitialWrite.current = false;
      return;
    }

    const result = writeGoals(goals);
    if (result.status === "error") {
      persistenceStatusRef.current = "blocked";
      setPersistenceError(result.error);
      setPersistenceStatus("blocked");
    }
  }, [goals, persistenceStatus]);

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
