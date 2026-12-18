import '@fontsource/zen-old-mincho/japanese-400.css';
import '@fontsource/zen-old-mincho/japanese-600.css';
import '@fontsource/zen-old-mincho/latin-400.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/cormorant-garamond/600.css';
import './styles/kintsugi.css';
import { KintsugiApp } from './ui/kintsugiApp';

import { initializeGameSave } from './native/gameSave';

async function startGame(root: HTMLElement): Promise<void> {
  try {
    await initializeGameSave();
  } catch (error) {
    console.error('Could not load game save', error);
    root.innerHTML = '<div role="alert"><p>セーブデータを読み込めませんでした。</p><button type="button">再読み込み</button></div>';
    root.querySelector('button')?.addEventListener('click', () => location.reload());
    return;
  }
  new KintsugiApp(root);
}

const appRoot = document.getElementById('app');
if (appRoot) void startGame(appRoot);
