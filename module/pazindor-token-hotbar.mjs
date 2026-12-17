import { registerHotbarRefreshHooks } from "./configs/hooks.mjs";
import { registerTokenHotbarKeybindings } from "./configs/keybindings.mjs";
import { registerTokenHotbarSettings } from "./configs/settings.mjs";
import { preloadHandlebarsTemplates } from "./configs/templates.mjs";
import TokenHotbar from "./hotbar/hotbar.mjs";
import { daggerheartConfig } from "./systems/daggerheart.mjs";
import { dc20Config } from "./systems/dc20.mjs";
import { dnd5eConfig } from "./systems/dnd5e.mjs";
import { drawSteelConfig } from "./systems/draw-steel.mjs";
import { nimbleConfig } from "./systems/nimble.mjs";
import { pf1Config } from "./systems/pf1.mjs";
import { pf2eConfig } from "./systems/pf2e.mjs";

Hooks.once("init", async function() {
  registerTokenHotbarSettings();
  registerTokenHotbarKeybindings();
  CONFIG.ui.hotbar = TokenHotbar;

  window.PTH = {
    handleSlotUse: () => {ui.notifications.warn(game.i18n.localize("PTH.NO_SLOT_USE_CONFIGURED"))},
    health: {max: "", current: "", temp: "", negative: false},
    actions: [],
    hideForActorType: []
  };
  switch (game.system.id) {
    case "dnd5e": dnd5eConfig(); break;
    case "pf1": pf1Config(); break;
    case "pf2e": pf2eConfig(); break;
    case "dc20rpg": dc20Config(); break;
    case "daggerheart": daggerheartConfig(); break;
    case "draw-steel": drawSteelConfig(); break;
    case "nimble": nimbleConfig(); break;
  }
});

Hooks.once("ready", async function() {
  preloadHandlebarsTemplates();
  registerHotbarRefreshHooks();
});