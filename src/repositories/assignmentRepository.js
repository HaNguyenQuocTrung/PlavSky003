import { createLocalStorageAdapter, createRepository } from "./createRepository";

export const createAssignmentRepository = (adapter) => createRepository({ adapter });
export const assignmentRepository = createAssignmentRepository(createLocalStorageAdapter("plavsky-assignments"));
