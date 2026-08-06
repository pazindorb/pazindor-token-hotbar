import { RollDialog } from "../hotbar/roll-dialog.mjs";

export function drawSteelConfig() {
  PTH.hideForActorType = ["party"];
  PTH.portraitOverlay = portraitOverlay;

  PTH.handleSlotUse = (slot, options) => {
    switch (slot.slotType) {
      case "item": {
        const item = ui.hotbar.actor.items.get(slot.itemId);
        if (typeof item?.system?.roll === "function") return item.system.roll({event: options?.event});
        return item?.sheet?.render({force: true});
      }
      case "macro":
        return fromUuid(slot.uuid).then(macro => macro?.execute());
    }
  };

  PTH.getItemQuantity = item => {
    const quantity = item.system?.quantity;
    if (quantity == null) return null;
    return quantity !== 1 || item.type === "treasure" ? quantity : null;
  };

  PTH.generateMarker = slot => {
    if (slot.slotType !== "item" || slot.type !== "ability") return;
    const icon = {
      main: "fa-sword",
      maneuver: "fa-person-running",
      freeManeuver: "fa-bolt",
      triggered: "fa-reply",
      freeTriggered: "fa-reply-all",
      move: "fa-shoe-prints"
    }[slot.system?.type];
    return icon ? `<i class="fa-solid ${icon}"></i>` : "";
  };

  PTH.autofill = actor => actor.items.filter(item => typeof item.system?.roll === "function");

  PTH.collectResourcePaths = actor => {
    const resources = {};
    if (actor.system?.hero?.primary) {
      resources["system.hero.primary.value"] = actor.system.hero.primary.label ?? game.i18n.localize("PTH.DRAW_STEEL.HEROIC_RESOURCE");
    }
    if (actor.system?.hero?.epic) {
      resources["system.hero.epic.value"] = actor.system.hero.epic.label ?? game.i18n.localize("PTH.DRAW_STEEL.EPIC_RESOURCE");
    }
    if (actor.system?.hero && actor.system.hero.surges != null) {
      resources["system.hero.surges"] = game.i18n.localize("PTH.DRAW_STEEL.SURGES");
    }
    if (actor.system?.recoveries) {
      resources["system.recoveries.value"] = game.i18n.localize("PTH.DRAW_STEEL.RECOVERIES");
    }
    return resources;
  };

  PTH.actions = [
    {
      key: "spendRecovery",
      label: "PTH.DRAW_STEEL.SPEND_RECOVERY",
      icon: "fas fa-heart-circle-plus",
      action: actor => actor.system.spendRecovery?.(),
      hide: actor => typeof actor.system?.spendRecovery !== "function"
    },
    {
      key: "spendStaminaHeroToken",
      label: "PTH.DRAW_STEEL.REGAIN_STAMINA_HERO_TOKENS",
      icon: "fas fa-heart-pulse",
      action: actor => actor.system.spendStaminaHeroToken?.(),
      hide: actor => typeof actor.system?.spendStaminaHeroToken !== "function"
    },
    {
      key: "gainSurges",
      label: "PTH.DRAW_STEEL.GAIN_SURGES_HERO_TOKEN",
      icon: "fas fa-circle-bolt",
      action: gainSurges,
      hide: actor => actor.type !== "hero" || actor.system?.hero?.surges == null
    },
    {
      key: "respite",
      label: "PTH.DRAW_STEEL.RESPITE",
      icon: "fas fa-campground",
      action: actor => actor.system.takeRespite?.(),
      hide: actor => actor.type !== "hero" || typeof actor.system?.takeRespite !== "function"
    },
    {
      key: "basicRoll",
      label: "PTH.DRAW_STEEL.CHARACTERISTIC_ROLL",
      icon: "fas fa-dice-d10",
      action: actor => new RollDialog(actor, prepareCharacteristicRolls()).render(true),
      hide: actor => typeof actor.rollCharacteristic !== "function"
    }
  ];

  PTH.filters = [
    abilityFilter("PTH.DRAW_STEEL.FILTER.MAIN", "fas fa-sword", "main"),
    abilityFilter("PTH.DRAW_STEEL.FILTER.MANEUVER", "fas fa-person-running", "maneuver", "freeManeuver"),
    abilityFilter("PTH.DRAW_STEEL.FILTER.TRIGGERED", "fas fa-reply", "triggered", "freeTriggered"),
    abilityFilter("PTH.DRAW_STEEL.FILTER.MOVE", "fas fa-shoe-prints", "move")
  ];

  PTH.health = {
    current: "system.stamina.value",
    max: "system.stamina.max",
    temp: "system.stamina.temporary",
    negative: true
  };
}

async function gainSurges(actor) {
  const heroTokens = game.actors.heroTokens;
  const spend = await ds.applications.api.DSDialog.confirm({
    window: {
      title: "DRAW_STEEL.Setting.HeroTokens.GainSurges.label",
      icon: "fa-solid fa-bolt-lightning"
    },
    content: `<p>${game.i18n.format("DRAW_STEEL.Setting.HeroTokens.GainSurges.dialogContent", {
      value: heroTokens.value
    })}</p>`,
    rejectClose: false
  });

  if (!spend) return actor;
  const valid = await heroTokens.spendToken("gainSurges", {flavor: actor.name});
  if (valid !== false) {
    await actor.update({"system.hero.surges": actor.system.hero.surges + 2});
  }
  return actor;
}

function abilityFilter(label, icon, ...types) {
  return {
    label,
    icon,
    filter: slot => slot.slotType === "item" && slot.type === "ability" && types.includes(slot.system?.type)
  };
}

function prepareCharacteristicRolls() {
  return [Object.entries(ds.CONFIG.characteristics ?? {}).map(([key, characteristic]) => ({
    name: game.i18n.localize(characteristic.label ?? key),
    roll: (actor, event) => actor.rollCharacteristic(key, {event})
  }))];
}

function portraitOverlay(actor) {
  if (!actor.dead) return "";
  let content = '<div class="main-overlay" style="margin-top: 20px; padding: 2px;">';
  content += `<div style="display: flex; justify-content: center; align-items:center;" data-tooltip="${game.i18n.localize('PTH.DEATH')}">`
  content += '<i class="fa-solid fa-5x fa-skull" style="margin: 0px 3px; color: #ff0000; text-shadow: -1px 0 #000000, 0 1px #000000, 1px 0 #000000, 0 -1px #000000;"></i>'
  content += '</div>';
  content += '</div>';
  return content;
}
