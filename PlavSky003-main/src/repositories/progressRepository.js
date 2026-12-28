import { createLocalStorageAdapter, createRepository } from "./createRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";
import { createHttpAdapter } from "./httpAdapter";

export const createProgressRepository = (adapter) => createRepository({ adapter });
export const progressRepository = createProgressRepository(IS_AWS_MODE ? createHttpAdapter({ resourcePath: "/api/v1/learning/progress", apiClient }) : createLocalStorageAdapter("plavsky-progress"));
