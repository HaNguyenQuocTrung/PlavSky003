import { createContext, useContext, useEffect, useMemo, useState } from "react";

const GoalsContext = createContext();
const STORAGE_KEY = "plavsky-goals";

const blank = [];

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return blank;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : blank;
  } catch {
    return blank;
  }
}

export function GoalsProvider({ children }) {
  const [goals, setGoals] = useState(read);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  }, [goals]);

  const addGoal = (goal) =>
    setGoals((g) => [
      {
        id: Date.now().toString(),
        createdAt: new Date().toISOString(),
        completedAt: null,
        ...goal,
      },
      ...g,
    ]);

  const updateGoal = (id, updates) =>
    setGoals((g) =>
      g.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    );

  const deleteGoal = (id) =>
    setGoals((g) => g.filter((item) => item.id !== id));

  const value = useMemo(
    () => ({ goals, addGoal, updateGoal, deleteGoal }),
    [goals],
  );

  return (
    <GoalsContext.Provider value={value}>{children}</GoalsContext.Provider>
  );
}

export const useGoals = () => useContext(GoalsContext);
