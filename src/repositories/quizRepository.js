import { createLocalStorageAdapter, createRepository } from "./createRepository";

export const createQuizRepository = (adapter) => createRepository({ adapter });
export const quizRepository = createQuizRepository(createLocalStorageAdapter("plavsky-quizzes"));
