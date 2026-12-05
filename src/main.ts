import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { mountStage } from './stage';
import { mountTray } from './tray';
import { mountInspector } from './inspector';
import { presetNames, presetScene } from './presets';
import { findObj, onChange, parseScene, removeChip, removeObject, select, setScene, state, toJSON } from './scene';

const $ = (id: string) => document.getElementById(id)!;

mountStage($('stage'));
mountTray($('tray'));
mountInspector($('inspector'));

const msg = (text: string, err = false) => {
  $('msg').textContent = text;
  $('msg').classList.toggle('err', err);
  clearTimeout((msg as any).t);
  (msg as any).t = setTimeout(() => ($('msg').textContent = ''), 2500);
};

const preset = $('preset') as HTMLSelectElement;
const empty = () => setScene({ version: 1, objects: [] });
preset.append(new Option('preset: none', ''), ...presetNames.map((n) => new Option(`preset: ${n}`, n)));
preset.onchange = () => (preset.value ? setScene(presetScene(preset.value)) : empty());
$('clear').onclick = () => { preset.value = ''; empty(); };
onChange(() => ($('empty').hidden = state.scene.objects.length > 0));
empty();

$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(toJSON()); msg('copied'); }
  catch { prompt('copy scene json', toJSON()); }
};

$('paste').onclick = async () => {
  let text: string | null = null;
  try { text = await navigator.clipboard.readText(); } catch { text = prompt('paste scene json'); }
  if (!text) return;
  try { setScene(parseScene(text)); msg('pasted'); }
  catch (e) { msg(`paste failed: ${(e as Error).message}`, true); }
};

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea, select')) return;
  const obj = findObj(state.selected);
  if (e.key === 'Escape') select(null);
  if ((e.key === 'Backspace' || e.key === 'Delete') && obj) {
    e.preventDefault();
    if (state.selectedChip) removeChip(obj, state.selectedChip);
    else removeObject(obj.id);
  }
});
