/**
 * PDF export, behind its own entry point.
 *
 * jsPDF is ~350 kB and most sessions never export, so it is kept out of the
 * builder's main graph. The toolbar reaches it through a dynamic `import()`;
 * this subpath is for calling it directly:
 *
 * ```ts
 * import { downloadFormAsPDF } from '@kraftwizard/forms-builder/pdf-export';
 *
 * downloadFormAsPDF(schema, { title: 'Application form' });
 * ```
 */
export { exportFormToPDF, downloadFormAsPDF, type PDFExportConfig, type PDFFont } from './utils/pdfExport';
