import { parseReaderPayload, type ReaderDocument } from './reader.ts';

/* -------------------------------------------------------------------------- */
/* Fichier de lecture importé : conservé pour rouvrir la lecture au rechargement */
/* -------------------------------------------------------------------------- */

/**
 * Le document lui-même (images d'origine comprises) est stocké dans IndexedDB :
 * il peut dépasser la taille permise par localStorage. Un repère dans
 * localStorage indique qu'un fichier de lecture est ouvert ; il permet au
 * démarrage de savoir s'il faut attendre la lecture d'IndexedDB.
 */

const DB_NAME = 'trame-reader';
const DB_VERSION = 1;
const STORE_NAME = 'documents';
const DOCUMENT_KEY = 'current';
const HINT_KEY = 'trame.reader-document.v1';

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readHint(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHint(open: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (open) window.localStorage.setItem(HINT_KEY, '1');
    else window.localStorage.removeItem(HINT_KEY);
  } catch {
    /* Stockage indisponible : le document reste utilisable dans la session. */
  }
}

/** Vrai si un fichier de lecture a été importé et n'a pas été quitté. */
export function hasStoredReaderDocument(): boolean {
  return readHint();
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('READER_STORAGE_UNAVAILABLE'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('READER_STORAGE_ERROR'));
    request.onblocked = () => reject(new Error('READER_STORAGE_BLOCKED'));
  });
}

function readDocumentRecord(db: IDBDatabase): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(DOCUMENT_KEY);
    let result: unknown;
    request.onsuccess = () => {
      result = request.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error('READER_STORAGE_ERROR'));
    tx.onabort = () => reject(tx.error ?? new Error('READER_STORAGE_ABORTED'));
  });
}

function writeDocumentRecord(db: IDBDatabase, value: ReaderDocument | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    if (value) store.put(value, DOCUMENT_KEY);
    else store.delete(DOCUMENT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('READER_STORAGE_ERROR'));
    tx.onabort = () => reject(tx.error ?? new Error('READER_STORAGE_ABORTED'));
  });
}

/**
 * Relit le fichier de lecture conservé. Renvoie null si aucun fichier n'est
 * ouvert ou si le stockage est illisible ; le repère est alors effacé.
 */
export async function loadReaderDocument(): Promise<ReaderDocument | null> {
  if (!readHint()) return null;
  try {
    const db = await openDatabase();
    try {
      const record = await readDocumentRecord(db);
      if (!isRecord(record) || typeof record.fingerprint !== 'string' || !isRecord(record.payload)) {
        writeHint(false);
        return null;
      }
      const payload = parseReaderPayload(record.payload);
      return { payload, fingerprint: record.fingerprint };
    } finally {
      db.close();
    }
  } catch {
    writeHint(false);
    return null;
  }
}

/** Conserve le fichier de lecture importé pour le rouvrir au prochain chargement. */
export async function storeReaderDocument(document: ReaderDocument): Promise<void> {
  const db = await openDatabase();
  try {
    await writeDocumentRecord(db, document);
  } finally {
    db.close();
  }
  writeHint(true);
}

/** Efface le fichier de lecture conservé (bouton « Quitter »). */
export async function clearReaderDocument(): Promise<void> {
  writeHint(false);
  try {
    const db = await openDatabase();
    try {
      await writeDocumentRecord(db, null);
    } finally {
      db.close();
    }
  } catch {
    /* Le repère est effacé : la lecture ne se rouvrira pas. */
  }
}
