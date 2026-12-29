import { createLocalStorageAdapter, createRepository } from "./createRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";
import { createHttpAdapter } from "./httpAdapter";

export const createClassroomRepository = (adapter) => createRepository({ adapter });
export const classroomRepository = createClassroomRepository(IS_AWS_MODE ? createHttpAdapter({ resourcePath: "/api/v1/classrooms", apiClient }) : createLocalStorageAdapter("plavsky-classrooms"));
