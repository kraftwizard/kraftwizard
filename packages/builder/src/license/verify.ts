/**
 * The licence check lives in `sdk/shared/license/`, shared with the workflow
 * builder so both products use one verifier and one key ring. It is bundled
 * into this package at build time.
 */
export * from '../../../../shared/license/verify';
