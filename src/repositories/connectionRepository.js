import { createLocalStorageAdapter, createRepository } from "./createRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";
import { createHttpAdapter } from "./httpAdapter";

export const createConnectionRepository = (adapter) => createRepository({ adapter });
export const connectionRepository = createConnectionRepository(IS_AWS_MODE ? createHttpAdapter({ resourcePath: "/api/v1/parent/connections", apiClient }) : createLocalStorageAdapter("plavsky-connections"));
