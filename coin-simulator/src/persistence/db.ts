import Dexie, { type EntityTable } from 'dexie';
import type { Snapshot } from './snapshot';

interface KvRow {
  key: string;
  value: unknown;
}

const SESSION_KEY = 'session';

class SimDb extends Dexie {
  kv!: EntityTable<KvRow, 'key'>;

  constructor(name = 'coin-simulator') {
    super(name);
    this.version(1).stores({ kv: 'key' });
  }
}

let db: SimDb | null = null;
const getDb = () => (db ??= new SimDb());

/** 테스트에서 다른 DB 이름으로 바꿔 쓰기 위한 용도입니다. */
export function useDatabase(name: string) {
  db?.close();
  db = new SimDb(name);
}

/** IndexedDB를 못 쓰는 환경(사생활 보호 모드 등)에서도 앱이 멈추지 않도록 오류는 삼킵니다. */
export async function saveSnapshot(snapshot: Snapshot): Promise<void> {
  try {
    await getDb().kv.put({ key: SESSION_KEY, value: snapshot });
  } catch {
    /* 저장 실패는 무시: 다음 변경 때 다시 시도합니다. */
  }
}

export async function loadSnapshotRaw(): Promise<unknown> {
  try {
    return (await getDb().kv.get(SESSION_KEY))?.value ?? null;
  } catch {
    return null;
  }
}

export async function clearSnapshot(): Promise<void> {
  try {
    await getDb().kv.delete(SESSION_KEY);
  } catch {
    /* 무시 */
  }
}
