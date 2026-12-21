/**
 * The step registry: the manifests the editor shows and the runtime
 * accepts. Handlers live with the runtime; a registry holds data only, so the
 * editor can use the same one.
 */
import { BUILT_IN_STEPS } from './manifests';
import type { AppEventType, SettingsField, StepManifest } from './types';

const TYPE = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/;

/** The step manifests by type. Starts empty; {@link createStepRegistry} starts with the built-ins. */
export class StepRegistry {
  private readonly manifests = new Map<string, StepManifest>();
  private readonly appEvents = new Map<string, AppEventType>();

  constructor(manifests: Iterable<StepManifest> = []) {
    for (const m of manifests) this.register(m);
  }

  /**
   * Adds a step type, or replaces one with the same type. A setting without
   * `props` gets empty ones, so the editor can draw it.
   */
  register(manifest: StepManifest): this {
    if (!manifest?.type) throw new Error('A step manifest needs a type, such as orbit.createTicket');
    if (!TYPE.test(manifest.type)) {
      throw new Error(`A step type is lower-camel words joined by dots, such as orbit.createTicket — got “${manifest.type}”`);
    }
    if (!Number.isInteger(manifest.version) || manifest.version < 1) {
      throw new Error(`${manifest.type}: version must be a whole number from 1`);
    }
    if (!Array.isArray(manifest.settings)) throw new Error(`${manifest.type}: settings must be a list of fields`);
    if (manifest.event !== undefined && (!manifest.trigger || !TYPE.test(manifest.event))) throw new Error(`${manifest.type}: a trigger’s event is an event type, such as deal.won`);
    if (manifest.settings.some((f) => !f.props)) manifest = { ...manifest, settings: manifest.settings.map((f) => (f.props ? f : { ...f, props: {} as SettingsField['props'] })) };
    this.manifests.set(manifest.type, manifest);
    return this;
  }

  get(type: string): StepManifest | undefined {
    return this.manifests.get(type);
  }

  has(type: string): boolean {
    return this.manifests.has(type);
  }

  list(): StepManifest[] {
    return [...this.manifests.values()];
  }

  /**
   * Registers an app event the host emits, with its payload's schema
   *: the editor lists it for App event triggers and waits, and
   * `runtime.emit()` refuses a payload that doesn't fit it.
   */
  registerEvent(e: AppEventType): this {
    if (!TYPE.test(e?.type ?? '')) throw new Error(`“${e?.type}” isn’t an event type, such as deal.stageChanged`);
    this.appEvents.set(e.type, e);
    return this;
  }

  /** A registered app event. */
  event(type: string): AppEventType | undefined {
    return this.appEvents.get(type);
  }

  /** The registered app events. */
  events(): AppEventType[] {
    return [...this.appEvents.values()];
  }

  /**
   * The step types an allowlist permits. Entries are types
   * (`email.send`) or groups (`Logic`); `null` permits everything.
   */
  allowedTypes(allowlist: readonly string[] | null | undefined): Set<string> {
    if (!allowlist) return new Set(this.manifests.keys());
    const out = new Set<string>();
    for (const entry of allowlist) {
      if (this.manifests.has(entry)) out.add(entry);
      else for (const m of this.manifests.values()) if (m.group === entry) out.add(m.type);
    }
    return out;
  }
}

/** A registry holding the built-in steps. */
export function createStepRegistry(extra: Iterable<StepManifest> = []): StepRegistry {
  return new StepRegistry([...BUILT_IN_STEPS, ...extra]);
}
