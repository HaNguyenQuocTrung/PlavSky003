import { createLocalStorageAdapter, createRepository } from "./createRepository";

export const createFeedbackRepository = (adapter) => createRepository({ adapter });
export const feedbackRepository = createFeedbackRepository(createLocalStorageAdapter("plavsky-feedback"));
