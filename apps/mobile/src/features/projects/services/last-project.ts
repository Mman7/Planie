import * as SecureStore from "expo-secure-store";
import { isProjectId } from "./projects";

const LAST_PROJECT_KEY = "planie.lastProjectId";

export async function getLastProjectId() {
  const value = await SecureStore.getItemAsync(LAST_PROJECT_KEY);
  if (!value || !isProjectId(value)) return null;
  return value;
}

export async function rememberLastProjectId(projectId: string) {
  await SecureStore.setItemAsync(LAST_PROJECT_KEY, projectId);
}

export async function forgetLastProjectId() {
  await SecureStore.deleteItemAsync(LAST_PROJECT_KEY);
}
