import { test, expect } from '@playwright/test';
import { field, fixture, openEditor, saveButton, saveStatus, select, setField, step } from './editor';

/** Saving through the host's `onSave`: what it is given, and what the editor shows after. */

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await select(page, 'Remember the greeting');
});

test('Save calls onSave with the edited definition and clears the unsaved state', async ({ page }) => {
  await setField(field(page, 'Value *', 'combobox'), 'Hi there');
  await expect(saveStatus(page)).toHaveText('Unsaved changes');
  await expect(saveButton(page)).toHaveAccessibleName('Save');

  await saveButton(page).click();

  await expect(saveButton(page)).toHaveAccessibleName('Saved');
  await expect(saveStatus(page)).toHaveText('');
  const saves = await fixture.saves(page);
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ baseRevision: 1, force: false });
  expect(saves[0].definition.nodes.find((n) => n.id === 'greet')?.settings).toEqual({ name: 'greeting', value: 'Hi there' });
});

test('an edit made while a slow save is under way stays unsaved, and the next save sends it (G-06)', async ({ page }) => {
  await fixture.nextSave(page, 'hold');
  await setField(field(page, 'Value *', 'combobox'), 'First');
  await saveButton(page).click();
  await expect(saveStatus(page)).toHaveText('Saving…');
  await expect(saveButton(page)).toBeDisabled();

  // Edited while the host is still saving "First".
  await setField(field(page, 'Name *'), 'salutation');
  await expect(step(page, 'Remember the greeting')).toContainText('vars.salutation = First');
  await fixture.release(page);

  // What was sent is saved; the later edit is not.
  await expect(saveStatus(page)).toHaveText('Unsaved changes');
  await expect(saveButton(page)).toHaveAccessibleName('Save');
  await expect(saveButton(page)).toBeEnabled();
  let saves = await fixture.saves(page);
  expect(saves).toHaveLength(1);
  expect(saves[0].definition.nodes.find((n) => n.id === 'greet')?.settings).toEqual({ name: 'greeting', value: 'First' });

  await saveButton(page).click();
  await expect(saveButton(page)).toHaveAccessibleName('Saved');
  saves = await fixture.saves(page);
  expect(saves).toHaveLength(2);
  expect(saves[1].baseRevision).toBe(2);
  expect(saves[1].definition.nodes.find((n) => n.id === 'greet')?.settings).toEqual({ name: 'salutation', value: 'First' });
});

test('a save conflict shows the conflict alert, keeps the edits, and "Keep mine and save" forces the save', async ({ page }) => {
  await fixture.nextSave(page, 'conflict');
  await setField(field(page, 'Value *', 'combobox'), 'Mine');
  await saveButton(page).click();

  const alert = page.getByRole('alert').filter({ hasText: 'Grace saved this workflow' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('while you were editing. Your changes are still here.');
  await expect(alert.getByRole('button', { name: 'Load their version' })).toBeVisible();
  await expect(saveStatus(page)).toHaveText('Unsaved changes');
  await expect(step(page, 'Remember the greeting')).toContainText('vars.greeting = Mine');

  await alert.getByRole('button', { name: 'Keep mine and save' }).click();

  await expect(alert).toHaveCount(0);
  await expect(saveButton(page)).toHaveAccessibleName('Saved');
  const saves = await fixture.saves(page);
  expect(saves.map((s) => s.force)).toEqual([false, true]);
  expect(saves[1].definition.nodes.find((n) => n.id === 'greet')?.settings.value).toBe('Mine');
});

test('"Load their version" on a save conflict loads the other version, one undo from the edits', async ({ page }) => {
  await fixture.nextSave(page, 'conflict');
  await setField(field(page, 'Value *', 'combobox'), 'Mine');
  await saveButton(page).click();

  const alert = page.getByRole('alert').filter({ hasText: 'Grace saved this workflow' });
  await alert.getByRole('button', { name: 'Load their version' }).click();
  await expect(alert).toHaveCount(0);
  await expect(step(page, 'Remember the greeting')).toContainText('vars.greeting = Hello');
  await expect(saveButton(page)).toHaveAccessibleName('Saved');
  await expect(page.getByText('Loaded Grace’s version — undo to get yours back')).toBeVisible();
});
