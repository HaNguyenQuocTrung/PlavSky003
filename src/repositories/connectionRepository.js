import { createLocalStorageAdapter, createRepository } from "./createRepository";

export const createConnectionRepository = (adapter) => createRepository({ adapter });
export const connectionRepository = createConnectionRepository(createLocalStorageAdapter("plavsky-connections"));
