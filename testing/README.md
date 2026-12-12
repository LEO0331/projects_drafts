# Jest learning examples (historical)

This directory is an educational experiment, not part of the maintained skill-gen application. Install its own locked dependencies and run from the repository root:

```bash
npm ci --prefix testing --ignore-scripts
npm test --prefix testing
npm run test:watch --prefix testing
```

The default suite demonstrates correct assertions and uses a virtual local axios mock. It does not require an HTTP service or add an axios dependency. The original sample implementation retains its historical axios import; do not copy it as production code.

To see deliberately incorrect assertions fail, run:

```bash
npm run test:examples --prefix testing
```

That command is expected to exit nonzero with five failures: incorrect arithmetic, reference vs deep equality, invalid email, missing Promise return/await, and a nonexistent response property. These demonstrations are excluded from normal Jest discovery and from the skill-gen CI gate. The separate dependency-security workflow verifies the normal offline suite when this experiment changes.
