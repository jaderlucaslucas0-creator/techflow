// Carregado no <head> para aplicar o tema antes de a tela aparecer.
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => localStorage.getItem('techflow-theme') || 'light';
  const apply = () => {
    const theme = saved();
    document.documentElement.dataset.theme = theme === 'auto' ? (system.matches ? 'dark' : 'light') : theme;
    document.querySelectorAll('[name=theme]').forEach(r => { r.checked = r.value === theme; });
  };
  apply();
  system.addEventListener('change', apply);
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.querySelectorAll('[name=theme]').forEach(r => r.addEventListener('change', () => {
      localStorage.setItem('techflow-theme', r.value);
      apply();
    }));
  });
})();
