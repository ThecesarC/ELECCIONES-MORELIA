import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, doc, getDoc, getDocFromServer, setDoc, deleteDoc } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { ElectionYear, ElectoralStore, ElectoralYearDataset } from "../types";

// Initialize Firebase
const app = initializeApp({
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId,
});

// Initialize Firestore with custom database ID if provided
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

/**
 * Saves KML text to Firestore database, chunking it if it's large to prevent exceeding the 1MB limit.
 * @param kmlText KML file contents
 * @param userEmail Email of the user performing the save
 */
export async function saveKmlToFirestore(kmlText: string, userEmail: string, districtsData?: any, customTimestamp?: number): Promise<void> {
  // 1. Determine previous number of chunks to clean up excess
  let prevNumChunks = 0;
  let prevNumDistrictsChunks = 0;
  try {
    const prevDocSnap = await getDoc(doc(db, "kml_data", "current"));
    if (prevDocSnap.exists()) {
      const prevData = prevDocSnap.data();
      if (prevData.isChunked) {
        prevNumChunks = prevData.numChunks || 0;
      }
      prevNumDistrictsChunks = prevData.numDistrictsChunks || 0;
    }
  } catch (err) {
    console.warn("Could not read previous metadata for cleanup:", err);
  }

  // 2. Split the KML text into chunks of 800,000 characters (~800KB)
  const chunkSize = 800000;
  const chunks: string[] = [];
  for (let i = 0; i < kmlText.length; i += chunkSize) {
    chunks.push(kmlText.substring(i, i + chunkSize));
  }
  const numChunks = chunks.length;

  // 3. Save all chunks in parallel
  const chunkPromises = chunks.map((chunkText, i) => {
    return setDoc(doc(db, "kml_data", `chunk_${i}`), {
      text: chunkText,
      chunkIndex: i,
    });
  });
  await Promise.all(chunkPromises);

  // Strip kmlDoc from districtsData to prevent serialization errors before storing
  let cleanDistrictsJson = null;
  if (districtsData) {
    try {
      const sanitized = JSON.parse(JSON.stringify(districtsData, (key, value) => {
        if (key === 'kmlDoc') return undefined; // Omit parsed XML doc, regenerate on load
        return value;
      }));
      cleanDistrictsJson = JSON.stringify(sanitized);
    } catch (e) {
      console.warn("Could not serialize districtsData:", e);
    }
  }

  // 4. Save districtsJson in chunks if needed
  let numDistrictsChunks = 0;
  if (cleanDistrictsJson) {
    const distChunks: string[] = [];
    for (let i = 0; i < cleanDistrictsJson.length; i += chunkSize) {
      distChunks.push(cleanDistrictsJson.substring(i, i + chunkSize));
    }
    numDistrictsChunks = distChunks.length;
    const distPromises = distChunks.map((chunkText, i) => {
      return setDoc(doc(db, "kml_data", `districts_chunk_${i}`), {
        text: chunkText,
        chunkIndex: i,
      });
    });
    await Promise.all(distPromises);
  }

  // 5. Save metadata document with explicit millisecond timestamp
  const ts = customTimestamp || Date.now();
  const docRef = doc(db, "kml_data", "current");
  await setDoc(docRef, {
    isChunked: true,
    numChunks,
    numDistrictsChunks,
    updatedAt: new Date(ts).toISOString(),
    updatedAtMs: ts,
    updatedBy: userEmail,
    districtsJson: (cleanDistrictsJson && cleanDistrictsJson.length < 300000) ? cleanDistrictsJson : null
  });

  // 6. Clean up any excess old chunks if the new KML has fewer chunks
  const deletePromises: Promise<void>[] = [];
  if (prevNumChunks > numChunks) {
    for (let i = numChunks; i < prevNumChunks; i++) {
      deletePromises.push(deleteDoc(doc(db, "kml_data", `chunk_${i}`)));
    }
  }
  if (prevNumDistrictsChunks > numDistrictsChunks) {
    for (let i = numDistrictsChunks; i < prevNumDistrictsChunks; i++) {
      deletePromises.push(deleteDoc(doc(db, "kml_data", `districts_chunk_${i}`)));
    }
  }
  if (deletePromises.length > 0) {
    try {
      await Promise.all(deletePromises);
    } catch (delErr) {
      console.warn("Could not delete obsolete chunks:", delErr);
    }
  }
}

export interface FirestoreKmlResult {
  kmlText: string | null;
  districtsData: any | null;
  updatedAtMs?: number;
}

/**
 * Retrieves KML text and districts data from Firestore database, reconstructing it from chunks if necessary.
 */
export async function getKmlFromFirestore(): Promise<FirestoreKmlResult | null> {
  try {
    const docRef = doc(db, "kml_data", "current");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      let districtsData = null;
      let districtsJsonStr: string | null = data.districtsJson || null;
      const updatedAtMs = data.updatedAtMs || (data.updatedAt ? new Date(data.updatedAt).getTime() : 0);

      // If districtsJson was chunked, reconstruct it
      if (!districtsJsonStr && data.numDistrictsChunks) {
        const numDistChunks = data.numDistrictsChunks || 0;
        const distChunkPromises = [];
        for (let i = 0; i < numDistChunks; i++) {
          distChunkPromises.push(getDoc(doc(db, "kml_data", `districts_chunk_${i}`)));
        }
        const distChunkSnaps = await Promise.all(distChunkPromises);
        let reconstructedDist = "";
        for (let i = 0; i < numDistChunks; i++) {
          if (distChunkSnaps[i].exists()) {
            reconstructedDist += distChunkSnaps[i].data().text || "";
          }
        }
        districtsJsonStr = reconstructedDist || null;
      }

      if (districtsJsonStr) {
        try {
          districtsData = JSON.parse(districtsJsonStr);
        } catch (e) {
          console.warn("Could not parse districtsJson from Firestore:", e);
        }
      }

      let kmlText: string | null = null;
      if (data.isChunked) {
        const numChunks = data.numChunks || 0;
        const chunkPromises = [];
        for (let i = 0; i < numChunks; i++) {
          chunkPromises.push(getDoc(doc(db, "kml_data", `chunk_${i}`)));
        }
        const chunkSnaps = await Promise.all(chunkPromises);
        let reconstructed = "";
        for (let i = 0; i < numChunks; i++) {
          const chunkSnap = chunkSnaps[i];
          if (chunkSnap.exists()) {
            reconstructed += chunkSnap.data().text || "";
          }
        }
        kmlText = reconstructed || null;
      } else {
        kmlText = data.kmlText || null;
      }

      return { kmlText, districtsData, updatedAtMs };
    }
    return null;
  } catch (error) {
    console.error("Error reading KML from Firestore:", error);
    throw error;
  }
}

/**
 * Persists a single election year dataset (2018, 2021, or 2024) for Distrito 17 in Firestore.
 * Automatically chunks payloads >= 750KB so statewide/large Excel files never hit Firestore's 1MB document limit.
 */
export async function saveElectoralYearToFirestore(
  year: ElectionYear,
  dataset: ElectoralYearDataset,
  userEmail: string,
  customTimestamp?: number
): Promise<void> {
  const path = `kml_data/electoral_d17_${year}`;
  const ts = customTimestamp || Date.now();
  try {
    let prevNumChunks = 0;
    try {
      const prevSnap = await getDoc(doc(db, "kml_data", `electoral_d17_${year}`));
      if (prevSnap.exists()) {
        const prev = prevSnap.data();
        if (prev?.isChunked) {
          prevNumChunks = Number(prev.numChunks || 0);
        }
      }
    } catch (e) {}

    const payloadStr = JSON.stringify(dataset);
    const chunkSize = 750000;

    if (payloadStr.length < chunkSize) {
      await setDoc(doc(db, "kml_data", `electoral_d17_${year}`), {
        year,
        isChunked: false,
        numChunks: 0,
        payloadJson: payloadStr,
        updatedAt: new Date(ts).toISOString(),
        updatedAtMs: ts,
        updatedBy: userEmail,
      });

      if (prevNumChunks > 0) {
        const dels: Promise<void>[] = [];
        for (let i = 0; i < prevNumChunks; i++) {
          dels.push(deleteDoc(doc(db, "kml_data", `electoral_d17_${year}_chunk_${i}`)));
        }
        await Promise.all(dels).catch(() => {});
      }
    } else {
      const chunks: string[] = [];
      for (let i = 0; i < payloadStr.length; i += chunkSize) {
        chunks.push(payloadStr.substring(i, i + chunkSize));
      }
      const numChunks = chunks.length;

      await Promise.all(
        chunks.map((text, i) =>
          setDoc(doc(db, "kml_data", `electoral_d17_${year}_chunk_${i}`), {
            year,
            chunkIndex: i,
            text,
          })
        )
      );

      await setDoc(doc(db, "kml_data", `electoral_d17_${year}`), {
        year,
        isChunked: true,
        numChunks,
        payloadJson: null,
        updatedAt: new Date(ts).toISOString(),
        updatedAtMs: ts,
        updatedBy: userEmail,
      });

      if (prevNumChunks > numChunks) {
        const dels: Promise<void>[] = [];
        for (let i = numChunks; i < prevNumChunks; i++) {
          dels.push(deleteDoc(doc(db, "kml_data", `electoral_d17_${year}_chunk_${i}`)));
        }
        await Promise.all(dels).catch(() => {});
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Deletes a single election year dataset (and its chunks) from Firestore.
 */
export async function deleteElectoralYearFromFirestore(year: ElectionYear): Promise<void> {
  const path = `kml_data/electoral_d17_${year}`;
  try {
    const snap = await getDoc(doc(db, "kml_data", `electoral_d17_${year}`));
    const numChunks = snap.exists() && snap.data()?.isChunked ? Number(snap.data()?.numChunks || 0) : 0;
    const dels: Promise<void>[] = [deleteDoc(doc(db, "kml_data", `electoral_d17_${year}`))];
    for (let i = 0; i < numChunks; i++) {
      dels.push(deleteDoc(doc(db, "kml_data", `electoral_d17_${year}_chunk_${i}`)));
    }
    await Promise.all(dels);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Loads all stored election year datasets (2018, 2021, 2024) from Firestore, reconstructing chunked payloads if needed.
 */
export async function getElectoralFromFirestore(): Promise<{ store: ElectoralStore; updatedAtMs: number }> {
  const years: ElectionYear[] = ['2018', '2021', '2024'];
  const store: ElectoralStore = {};
  let maxUpdatedAtMs = 0;

  try {
    const snaps = await Promise.all(
      years.map((y) => getDoc(doc(db, "kml_data", `electoral_d17_${y}`)))
    );

    await Promise.all(
      snaps.map(async (snap, idx) => {
        const y = years[idx];
        if (!snap.exists()) return;
        const data = snap.data();
        const ms = Number(data?.updatedAtMs || 0);
        if (ms > maxUpdatedAtMs) maxUpdatedAtMs = ms;

        let jsonStr: string | null = data?.payloadJson || null;
        if (!jsonStr && data?.isChunked && Number(data?.numChunks || 0) > 0) {
          const count = Number(data.numChunks);
          const chunkSnaps = await Promise.all(
            Array.from({ length: count }, (_, i) =>
              getDoc(doc(db, "kml_data", `electoral_d17_${y}_chunk_${i}`))
            )
          );
          let combined = '';
          chunkSnaps.forEach((cs) => {
            if (cs.exists()) {
              combined += cs.data()?.text || '';
            }
          });
          jsonStr = combined || null;
        }

        if (jsonStr) {
          try {
            store[y] = JSON.parse(jsonStr) as ElectoralYearDataset;
          } catch (e) {
            console.warn(`Could not parse electoral dataset ${y} from Firestore:`, e);
          }
        }
      })
    );
  } catch (error) {
    console.warn("Could not load electoral datasets from Firestore:", error);
  }

  return { store, updatedAtMs: maxUpdatedAtMs };
}
