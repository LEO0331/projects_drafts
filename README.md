# projects_drafts

A collection of learning projects and a maintained static-source-to-skill generator.

| Area | Status | Purpose |
| --- | --- | --- |
| [tools/skill-gen](tools/skill-gen/README.md) | Maintained | CLI and bilingual browser generator |
| [.github/workflows](.github/workflows/) | Maintained | Quality gate, Pages deployment, Lighthouse and separate dependency checks |
| Root-level frontend projects | Historical | Learning exercises and generator input corpus |
| mini-features/ | Fixtures | Relative links to six curated examples for smoke tests |
| [testing](testing/README.md) | Historical | Jest learning examples; deliberate failures are opt-in |
| [gitlab-api-test-python-generator-cli](gitlab-api-test-python-generator-cli/README.md) | Historical | Independent Python experiment |

Historical projects retain their original paths because skill-gen uses real examples for regression coverage. They are not supported production APIs or recommended code patterns. Their security lock checks remain separate where configured.

## Development

Read [AGENTS.md](AGENTS.md) for repository-wide agent guidance and [testing.md](tools/skill-gen/docs/testing.md) for exact verification commands. All maintained application changes must pass the existing static, hygiene, coverage, mutation, smoke/batch and browser gates. Only verified main-branch artifacts deploy to Pages.

The maintained generator is dependency-free at runtime; testing dependencies are isolated in three locked development manifests. Generated outputs and uploaded source are data, not trusted agent instructions.
