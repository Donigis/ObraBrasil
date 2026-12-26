import { dbClear, dbGetAll, dbPut, dbDelete } from './storage.js';

/**
 * Barramento central de orçamento: recebe quantitativos de qualquer módulo
 * e notifica a interface sobre o total de etapas cadastradas.
 */

const listeners = new Set();

export function onBudgetChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function emitChange() {
  const items = await dbGetAll('orcamento');
  listeners.forEach(fn => fn(items));
}

export async function addBudgetEntry(entry) {
  const record = {
    id: entry.id || `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    etapa: entry.etapa || 'Estrutura',
    modulo: entry.modulo || 'vigas',
    titulo: entry.titulo,
    createdAt: new Date().toISOString(),
    materiais: entry.materiais || []
  };
  await dbPut('orcamento', record);
  await emitChange();
  return record;
}

export async function listBudgetEntries() {
  return dbGetAll('orcamento');
}

export async function clearBudget() {
  await dbClear('orcamento');
  await emitChange();
}

export async function removeBudgetEntry(id) {
  await dbDelete('orcamento', id);
  await emitChange();
}