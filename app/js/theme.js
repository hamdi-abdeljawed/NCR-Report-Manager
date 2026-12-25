const Theme = {
  get: () => localStorage.getItem('ncr-theme') || 'system',
  apply() {
    const t = Theme.get();
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  },
  set(t) { localStorage.setItem('ncr-theme', t); Theme.apply(); }
};
Theme.apply();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', Theme.apply);
