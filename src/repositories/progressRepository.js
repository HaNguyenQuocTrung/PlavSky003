import { createLocalStorageAdapter, createRepository } from "./createRepository";

export const createProgressRepository = (adapter) => createRepository({ adapter });
export const progressRepository = createProgressRepository(createLocalStorageAdapter("plavsky-progress"));
