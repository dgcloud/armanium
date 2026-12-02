export function applyTheme(theme: Record<string, string>): void {
  for (const [name, value] of Object.entries(theme)) {
    document.documentElement.style.setProperty(name, value);
  }
}
