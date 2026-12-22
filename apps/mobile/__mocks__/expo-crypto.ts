/** Doble de expo-crypto para las pruebas: identificadores aleatorios de node:crypto. */
import { randomUUID as nodeRandomUUID } from 'node:crypto';

export function randomUUID(): string {
  return nodeRandomUUID();
}
