import { generateSkillMarkdown, isGeneratorMode } from '../skillgen-core';
import type { GeneratorInput, GeneratorResult, GeneratorMode } from './contracts';

const valid: GeneratorInput = { mode: 'preserve', indexHtml: '<main></main>' };
const result: GeneratorResult = generateSkillMarkdown(valid);
const title: string = result.facts.html.title;
const usesFetch: boolean = result.facts.js.usesFetch;
void title;
void usesFetch;

declare const rawMode: unknown;
if (isGeneratorMode(rawMode)) {
  const mode: GeneratorMode = rawMode;
  generateSkillMarkdown({ mode });
}

// @ts-expect-error Unsupported modes must not compile.
generateSkillMarkdown({ mode: 'preview' });
// @ts-expect-error File contents must be strings.
generateSkillMarkdown({ scriptJs: 123 });
// @ts-expect-error Output flags are booleans, not strings.
const invalid: string = result.facts.js.usesFetch;
void invalid;
