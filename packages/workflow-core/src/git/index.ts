/**
 * @kraftwizard/workflow-core/git — definitions in a Git repository:
 * stable, reviewable JSON files, pushed and pulled through a `GitAdapter`
 * the host implements over its own Git hosting. Server-side; the editor
 * never loads it.
 *
 *   await pushToGit(git, definitions, { message: 'Publish lead routing v4' });
 *   const { definitions, problems } = await pullFromGit(git);
 */
export { stableJson, toGitFiles, fromGitFiles, pushToGit, pullFromGit } from '../format/environments';
export type { GitFile, GitAdapter } from '../format/environments';
