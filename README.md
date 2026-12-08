# storyforge

Agent story-animation library: a shared character/scene model rendered by
two interchangeable backends — Three.js (preview) and wgpu/Rust (final).

- `character-builder/` — the character builder. Parts are built separately,
  one part per batch, several types per part. Current batch: HEAD
  (see `character-builder/INTEGRATION-HEAD.md` for status and CI verdicts).
