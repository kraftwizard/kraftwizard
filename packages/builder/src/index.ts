/**
 * KraftWizard Builder
 * Drag-and-drop form builder component
 *
 * Styles are shipped separately and must be imported explicitly:
 *
 * ```ts
 * import '@kraftwizard/forms-components/styles.css';
 * import '@kraftwizard/forms-builder/styles.css';
 * ```
 *
 * A side-effect CSS import in the JS entry would force every consumer's
 * bundler to handle CSS just to import the component, and would make the
 * entry point unsafe to tree-shake.
 */

// Main component
export { FormBuilder } from './FormBuilder';
export type { FormBuilderProps } from './FormBuilder';

// The designer's own language (F-10): its strings' keys for `messages`, and
// the provider that sets it for panels laid out by hand.
export { BuilderLocaleProvider } from './i18n/BuilderLocaleProvider';
export type { BuilderLocaleProviderProps } from './i18n/BuilderLocaleProvider';
export type { MessageKey, Messages } from './i18n';

// Sub-components, for composing a designer of your own. Each carries the
// licence check: inside <BuilderLicense> (or <FormBuilder>) it uses that
// licence, and on its own it checks for itself.
import { Palette as PaletteBlock } from './components/Palette';
import { Canvas as CanvasBlock } from './components/Canvas';
import { PropertiesPanel as PropertiesPanelBlock } from './components/PropertiesPanel';
import { Toolbar as ToolbarBlock } from './components/Toolbar';
import { TreeView as TreeViewBlock } from './components/TreeView';
import { PreviewPanel as PreviewPanelBlock } from './components/PreviewPanel';
import { withLicense } from './license';

export const Palette = withLicense(PaletteBlock, 'Palette');
export const Canvas = withLicense(CanvasBlock, 'Canvas');
export const PropertiesPanel = withLicense(PropertiesPanelBlock, 'PropertiesPanel');
export const Toolbar = withLicense(ToolbarBlock, 'Toolbar');
export const TreeView = withLicense(TreeViewBlock, 'TreeView');
export const PreviewPanel = withLicense(PreviewPanelBlock, 'PreviewPanel');
export type { PreviewPanelProps } from './components/PreviewPanel';
export type { PaletteProps } from './components/Palette';
export type { ToolbarProps, ToolbarLayout } from './components/Toolbar';

// Store
export {
  useBuilderStore,
  useBuilderStoreApi,
  createBuilderStore,
  BuilderStoreProvider,
  clearBuilderDraft,
  DEFAULT_STORAGE_KEY,
} from './store';
export type { BuilderState, BuilderStore, BuilderStoreOptions, FieldLayout, DeviceView, UseBuilderStore } from './store';
// Named by `BuilderState`'s methods, so a caller can write them down.
export type { InsertTarget } from './store/structure';

// Templates
export { templates, getTemplate } from './templates';
export type { FormTemplate, HostTemplate, TemplatesSource } from './templates';

// The host's own editors and panels in the designer.
export type { PropertyEditorProps, PropertyEditors, BuilderSlots } from './hostUi';

// Code generation
export { generateCode, codeFilename, installCommand } from './utils/codegen';
export type { CodeTarget, GenerateCodeOptions } from './utils/codegen';

// Licensing
export { verifyLicense, isExemptOrigin, BuilderLicense } from './license';
export type { LicenseHost, LicensePayload, LicenseProduct, LicenseStatus, VerifyLicenseOptions, BuilderLicenseProps } from './license';
