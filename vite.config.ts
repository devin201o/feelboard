import { defineConfig } from 'vite';

// Two pages: the board and the docs.
export default defineConfig({
  build: { rolldownOptions: { input: { main: 'index.html', docs: 'docs.html' } } },
});
