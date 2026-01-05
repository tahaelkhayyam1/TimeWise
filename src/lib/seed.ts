'use client';
import { useEffect, useState } from 'react';
import { collection, doc, writeBatch, getDocs, Firestore, deleteDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import quotesData from './quotes.json';
import holidaysData from './holidays.json';

async function forceSeedCollection(
  db: Firestore,
  collectionName: string,
  data: any[],
  idField?: string
) {
  console.log(`Force seeding '${collectionName}' collection...`);
  const collectionRef = collection(db, collectionName);
  
  // Clear existing documents
  const existingDocs = await getDocs(collectionRef);
  if (!existingDocs.empty) {
    console.log(`Clearing existing documents in '${collectionName}'...`);
    const deleteBatch = writeBatch(db);
    existingDocs.docs.forEach(doc => {
      deleteBatch.delete(doc.ref);
    });
    await deleteBatch.commit();
    console.log(`'${collectionName}' cleared.`);
  }

  // Seed new data
  const seedBatch = writeBatch(db);
  data.forEach((item, index) => {
    // Use a dedicated ID field if provided, otherwise use the index as a string.
    const docId = idField ? item[idField] : `${index}`;
    const docRef = doc(db, collectionName, docId);
    seedBatch.set(docRef, item);
  });
  await seedBatch.commit();
  console.log(`'${collectionName}' collection seeded successfully.`);
}

async function seedCollectionIfEmpty(
  db: Firestore,
  collectionName: string,
  data: any[],
  idField?: string
) {
  const collectionRef = collection(db, collectionName);
  const snapshot = await getDocs(collectionRef);

  if (snapshot.empty) {
    console.log(`Seeding '${collectionName}' collection...`);
    const batch = writeBatch(db);
    data.forEach((item, index) => {
      const docId = idField ? item[idField] : `${index}`;
      const docRef = doc(db, collectionName, docId);
      batch.set(docRef, item);
    });
    await batch.commit();
    console.log(`'${collectionName}' collection seeded successfully.`);
  } else {
    console.log(`'${collectionName}' collection already contains data. Seeding skipped.`);
  }
}

export function useDataSeeder() {
  const firestore = useFirestore();
  const [isSeeding, setIsSeeding] = useState(true);
  
  useEffect(() => {
    async function seedData() {
      if (!firestore) return;
      try {
        await Promise.all([
          forceSeedCollection(firestore, 'quotes', quotesData.quotes),
          seedCollectionIfEmpty(firestore, 'holidays', holidaysData.holidays, 'date')
        ]);
      } catch (error) {
        console.error("Error seeding data:", error);
      } finally {
        setIsSeeding(false);
      }
    }
    seedData();
  }, [firestore]);

  return isSeeding;
}
