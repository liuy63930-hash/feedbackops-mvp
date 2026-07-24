import type { StorageCollection } from "@/types/feedbackops";
import { SEED_VERSION, STORAGE_SCHEMA_VERSION } from "./storage-keys";

export function isLocalStorageAvailable() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function readCollection<T>(key: string): T[] {
  if (!isLocalStorageAvailable()) return [];

  const rawValue = window.localStorage.getItem(key);
  if (!rawValue) return [];

  try {
    const collection = JSON.parse(rawValue) as Partial<StorageCollection<T>>;
    if (
      collection.schemaVersion !== STORAGE_SCHEMA_VERSION ||
      !Array.isArray(collection.records)
    ) {
      return [];
    }
    return collection.records;
  } catch {
    return [];
  }
}

export function writeCollection<T>(key: string, records: T[]) {
  if (!isLocalStorageAvailable()) return;

  const collection: StorageCollection<T> = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    seedVersion: SEED_VERSION,
    updatedAt: new Date().toISOString(),
    records,
  };

  window.localStorage.setItem(key, JSON.stringify(collection));
}

export function upsertRecord<T extends { id: string }>(key: string, record: T) {
  const records = readCollection<T>(key);
  const existingIndex = records.findIndex((item) => item.id === record.id);

  if (existingIndex === -1) records.push(record);
  else records[existingIndex] = record;

  writeCollection(key, records);
  return record;
}
