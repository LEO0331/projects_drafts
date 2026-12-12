import type { GeneratorApi, GeneratorInput, GeneratorResult, GeneratorMode } from './types/contracts';

export type { GeneratorInput, GeneratorResult, GeneratorMode };
export const generateSkillMarkdown: GeneratorApi['generateSkillMarkdown'];
export const isGeneratorMode: GeneratorApi['isGeneratorMode'];
export const MAX_INPUT_LENGTH: GeneratorApi['MAX_INPUT_LENGTH'];
