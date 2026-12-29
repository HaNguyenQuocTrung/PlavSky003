import { createLocalStorageAdapter, createRepository } from "./createRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";
import { createHttpAdapter } from "./httpAdapter";

export const createFeedbackRepository = (adapter) => createRepository({ adapter });
export const feedbackRepository = createFeedbackRepository(IS_AWS_MODE ? createHttpAdapter({ resourcePath: "/api/v1/feedback", apiClient }) : createLocalStorageAdapter("plavsky-feedback"));
