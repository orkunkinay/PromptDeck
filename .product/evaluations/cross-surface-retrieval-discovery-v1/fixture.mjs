const stamp = "2026-01-01T00:00:00.000Z";
function makePrompt(id, title, command, aliases, content) {
  return { id, title, command, aliases, tags: [], description: "", body: content, defaultVersionId: "v2", versions: [{ id: "v1", promptId: id, label: "Earlier", content: "KNOWN-V1", createdAt: stamp, createdBy: "local user", changelog: "Fixture", isDefault: false }, { id: "v2", promptId: id, label: "Current", content, createdAt: stamp, createdBy: "local user", changelog: "Fixture", isDefault: true }], variants: [], variables: {}, createdAt: stamp, updatedAt: stamp, usageCount: 0, useCount: 0 };
}
const prompts = [makePrompt("review-patch", "Review patch", "/review-patch", ["/gatecheck"], "KNOWN-V2"), makePrompt("plain-note", "Plain note", "/plain-note", [], "OTHER")];
export {
  makePrompt,
  prompts,
  stamp
};
