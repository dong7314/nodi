export const CODE_BLOCK_LANGUAGES: Record<
  string,
  { name: string; aliases?: string[] }
> = {
  text: { name: "일반 텍스트", aliases: ["plain", "plaintext", "txt"] },
  javascript: { name: "JavaScript", aliases: ["js"] },
  typescript: { name: "TypeScript", aliases: ["ts"] },
  jsx: { name: "JSX" },
  tsx: { name: "TSX" },
  html: { name: "HTML" },
  css: { name: "CSS" },
  json: { name: "JSON" },
  markdown: { name: "Markdown", aliases: ["md"] },
  python: { name: "Python", aliases: ["py"] },
  java: { name: "Java" },
  c: { name: "C" },
  cpp: { name: "C++", aliases: ["c++"] },
  csharp: { name: "C#", aliases: ["cs", "c#"] },
  go: { name: "Go", aliases: ["golang"] },
  rust: { name: "Rust", aliases: ["rs"] },
  php: { name: "PHP" },
  ruby: { name: "Ruby", aliases: ["rb"] },
  swift: { name: "Swift" },
  kotlin: { name: "Kotlin", aliases: ["kt"] },
  sql: { name: "SQL" },
  bash: { name: "Shell", aliases: ["sh", "shell", "zsh"] },
  yaml: { name: "YAML", aliases: ["yml"] },
};

export const CODE_BLOCK_LANGUAGE_OPTIONS = Object.entries(
  CODE_BLOCK_LANGUAGES,
).map(([value, language]) => ({
  value,
  label: language.name,
}));

export function resolveCodeBlockLanguage(info: string) {
  const requested = info
    .trim()
    .toLocaleLowerCase()
    .replace(/^language-/, "");
  if (!requested) return "text";
  for (const [languageId, language] of Object.entries(CODE_BLOCK_LANGUAGES)) {
    if (languageId.toLocaleLowerCase() === requested) return languageId;
    if (
      language.aliases?.some((alias) => alias.toLocaleLowerCase() === requested)
    )
      return languageId;
  }
  return "text";
}
