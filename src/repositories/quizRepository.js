import { createLocalStorageAdapter, createRepository } from "./createRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";
import { createHttpAdapter } from "./httpAdapter";

export const createQuizRepository = (adapter) => createRepository({ adapter });
export const quizRepository = createQuizRepository(IS_AWS_MODE ? createHttpAdapter({ resourcePath: "/api/v1/quizzes/attempts", apiClient }) : createLocalStorageAdapter("plavsky-quizzes"));
