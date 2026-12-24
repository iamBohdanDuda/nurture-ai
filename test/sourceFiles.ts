// Shared by the tests that keep colours and typography inside src/theme.
interface DirEntry {
  name: string;
  isDirectory: () => boolean;
}

const fs = require('fs') as {
  readdirSync: (dir: string, options: { withFileTypes: true }) => DirEntry[];
  readFileSync: (file: string, encoding: 'utf8') => string;
};

const path = require('path') as {
  resolve: (...segments: string[]) => string;
  join: (...segments: string[]) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};

const REPO_ROOT = path.resolve(process.cwd());
const SOURCE_DIRS = ['app', 'src'];
const THEME_DIR = path.join(REPO_ROOT, 'src', 'theme');

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.includes('.test.') &&
      !fullPath.startsWith(THEME_DIR + path.sep)
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

/** Lines of app code that break a rule, as `path:line: code`. */
export function findLineViolations(files: string[], predicate: (line: string) => boolean): string[] {
  return files.flatMap((file) =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line: string, idx: number) => ({ line, idx: idx + 1 }))
      .filter(({ line }) => predicate(line))
      .map(({ idx, line }) => `${relativePath(file)}:${idx}: ${line.trim()}`)
  );
}

export function relativePath(file: string): string {
  return path.relative(REPO_ROOT, file);
}

/** Every non-test source file in app/ and src/, except the theme itself. */
export function appSourceFiles(): string[] {
  return SOURCE_DIRS.flatMap((dir) => collectSourceFiles(path.join(REPO_ROOT, dir)));
}
