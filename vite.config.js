import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite reads this value during deployment. Set it to the repository name when
// publishing a project site, for example /sekatech/.
const repositoryName = process.env.GITHUB_REPOSITORY?.split('/')[1] || 'SekaTech';

export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_ACTIONS ? `/${repositoryName}/` : '/',
});
