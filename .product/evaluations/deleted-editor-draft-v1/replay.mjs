// Preserve the frozen observations; accept only the main tab's intentional leave confirmation.
import { chromium } from "playwright-core";
const launch = chromium.launchPersistentContext;
const leaveDialogs = [];
chromium.launchPersistentContext = async (...args) => {
  const context = await launch.call(chromium, ...args);
  const newPage = context.newPage.bind(context);
  let mainCreated = false;
  let acceptedDeparture = false;
  context.newPage = async (...pageArgs) => {
    const page = await newPage(...pageArgs);
    if (!mainCreated) {
      mainCreated = true;
      page.on("dialog", async (dialog) => {
        const expected = !acceptedDeparture && dialog.type() === "confirm" && /discard|unsaved|draft/i.test(dialog.message());
        leaveDialogs.push({ type: dialog.type(), message: dialog.message(), action: expected ? "accept intentional frozen sibling transition" : "dismiss unexpected main-tab dialog" });
        if (expected) { acceptedDeparture = true; await dialog.accept(); }
        else await dialog.dismiss();
      });
    }
    return page;
  };
  return context;
};
try {
  await import("./run.mjs");
} finally {
  chromium.launchPersistentContext = launch;
  console.error(JSON.stringify({ replayAdapter: "explicit frozen sibling departure", leaveDialogs }));
}
