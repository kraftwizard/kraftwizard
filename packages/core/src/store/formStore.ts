import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { FormStore } from '../types';
import type { FormSchema } from '../types/schema';
import { stripSensitiveValues } from '../utils/sensitiveValues';
import { formStoreState, outsideErrorsOf, submitsOf, type CreateFormStoreOptions } from './formStoreCore';

export { registerValidator } from './formStoreCore';
export type { CreateFormStoreOptions } from './formStoreCore';

/**
 * Create form store factory: the form store (./formStoreCore), held in
 * zustand so components subscribe to the parts they read.
 */
export function createFormStore(schemaInput: FormSchema, options: CreateFormStoreOptions = {}) {
  const { init, outsideErrors, submitting } = formStoreState(schemaInput, options, { stripSensitive: stripSensitiveValues });
  const store = create<FormStore>()(subscribeWithSelector(init));
  outsideErrorsOf.set(store, outsideErrors);
  submitsOf.set(store, submitting);
  return store;
}

/**
 * Type for the created store
 */
export type FormStoreInstance = ReturnType<typeof createFormStore>;
