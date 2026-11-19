import { createLocalStorageAdapter, createRepository } from "./createRepository";

export const createClassroomRepository = (adapter) => createRepository({ adapter });
export const classroomRepository = createClassroomRepository(createLocalStorageAdapter("plavsky-classrooms"));
