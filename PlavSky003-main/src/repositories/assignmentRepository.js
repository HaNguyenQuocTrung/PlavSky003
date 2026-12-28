import { createLocalStorageAdapter, createRepository } from "./createRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";
import { createHttpAdapter } from "./httpAdapter";

export const createAssignmentRepository = (adapter) => createRepository({ adapter });
export const assignmentRepository = createAssignmentRepository(IS_AWS_MODE ? createHttpAdapter({ resourcePath: "/api/v1/assignments", apiClient }) : createLocalStorageAdapter("plavsky-assignments"));
