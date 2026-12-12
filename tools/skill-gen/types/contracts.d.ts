export type GeneratorMode = 'preserve' | 'modernize';

export type GeneratorInput = {
  readonly sourceName?: string;
  readonly mode?: GeneratorMode;
  readonly indexHtml?: string;
  readonly styleCss?: string;
  readonly scriptJs?: string;
};

export type NormalizedGeneratorInput = Required<GeneratorInput>;

export type HtmlFacts = {
  title: string;
  ids: string[];
  classes: string[];
  scripts: string[];
  stylesheets: string[];
};

export type CssFacts = {
  cssVars: string[];
  imports: string[];
  mediaQueries: number;
  keyframes: string[];
  selectors: string[];
};

export type JsFacts = {
  eventTypes: string[];
  querySelectors: string[];
  usesFetch: boolean;
  usesLocalStorage: boolean;
  usesSessionStorage: boolean;
  usesTimers: boolean;
  urls: string[];
};

export type DependencyFacts = {
  externalUrls: string[];
  notes: string[];
};

export type GeneratorResult = {
  markdown: string;
  facts: {
    html: HtmlFacts;
    css: CssFacts;
    js: JsFacts;
    deps: DependencyFacts;
    warnings: string[];
  };
};

export type GeneratorApi = {
  readonly MAX_INPUT_LENGTH: number;
  generateSkillMarkdown(input: GeneratorInput): GeneratorResult;
  isGeneratorMode(value: unknown): value is GeneratorMode;
};
