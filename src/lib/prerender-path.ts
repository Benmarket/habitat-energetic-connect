import { relative, resolve, sep } from 'node:path';

/** Database slugs must never move generated output outside the build directory. */
export function prerenderOutput(root: string, route: string): string {
  if (!route.startsWith('/') || route.includes('\\') || route.includes('\0')) throw new Error('Invalid prerender route');
  const output = resolve(root, `.${route}/index.html`);
  const local = relative(resolve(root), output);
  if (local === '..' || local.startsWith(`..${sep}`) || resolve(root, local) !== output) throw new Error('Prerender route escapes output');
  return output;
}