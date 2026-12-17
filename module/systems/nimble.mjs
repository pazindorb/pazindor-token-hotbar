import TokenHotbar from "../hotbar/hotbar.mjs";
import { RollDialog } from "../hotbar/roll-dialog.mjs";

const ACTIVATABLE_TYPES = new Set(["feature", "monsterFeature", "object", "spell"]);
const HEROIC_ACTION_ICONS = {
  attack: "icons/svg/sword.svg",
  spell: "icons/svg/lightning.svg",
  move: "icons/svg/wingfoot.svg",
  assess: "icons/svg/eye.svg",
  defend: "icons/svg/shield.svg",
  interpose: "icons/svg/angel.svg",
  opportunity: "icons/svg/target.svg",
  help: "icons/svg/upgrade.svg",
  interposeAndDefend: "icons/svg/combat.svg",
  unarmedStrike: "icons/skills/melee/unarmed-punch-fist.webp"
};

export function nimbleConfig() {
  PTH.hideForActorType = ["partyInventory"];
  PTH.portraitOverlay = portraitOverlay;
  PTH.customDropHandler = dropHandler;
  PTH.isSlotValid = slot => slot.slotType === "heroicAction" && isHeroicActionSlot(slot);

  PTH.handleSlotUse = (slot) => {
    switch (slot.slotType) {
      case "item":
        return ui.hotbar.actor.items.get(slot.itemId)?.activate?.();
      case "macro":
        return fromUuid(slot.uuid).then(macro => macro?.execute());
      case "heroicAction":
        return game.nimble?.macros?.activateHeroicActionMacro?.(slot.actionId, slot.actionType);
    }
  };

  PTH.getItemQuantity = item => {
    if (item.type !== "object") return null;
    const quantity = item.system?.quantity;
    if (quantity == null) return null;
    return quantity !== 1 || isConsumable(item) ? quantity : null;
  };

  PTH.generateMarker = slot => {
    if (slot.slotType === "heroicAction") {
      return slot.actionType === "reaction"
        ? '<i class="fa-solid fa-reply"></i>'
        : '<i class="fa-solid fa-play"></i>';
    }
    if (slot.slotType !== "item") return "";

    let marker = "";
    const cost = slot.system?.activation?.cost;
    if (cost?.isReaction) {
      marker += '<i class="fa-solid fa-reply"></i>';
    } else if (cost?.type === "action") {
      const quantity = Number(cost.quantity ?? 1);
      if (quantity === 0) marker += '<i class="fa-solid fa-bolt"></i>';
      else marker += `<i class="fa-solid fa-play" data-tooltip="${quantity} ${game.i18n.localize("PTH.NIMBLE.ACTIONS")}"></i>`;
    }

    if (slot.type === "object" && slot.system?.equipped) {
      marker += '<i class="fa-solid fa-shield"></i>';
    }
    return marker;
  };

  PTH.autofill = actor => actor.items.filter(isAutofillItem);

  PTH.collectResourcePaths = actor => {
    if (actor.type !== "character") return {};
    return {
      "system.resources.mana.current": game.i18n.localize("PTH.NIMBLE.MANA"),
      "system.attributes.wounds.value": game.i18n.localize("PTH.NIMBLE.WOUNDS")
    };
  };

  PTH.actions = [
    {
      key: "fieldRest",
      label: "PTH.NIMBLE.FIELD_REST",
      icon: "far fa-hourglass-half",
      action: actor => actor.triggerRest?.({restType: "field"}),
      hide: actor => actor.type !== "character" || typeof actor.triggerRest !== "function"
    },
    {
      key: "safeRest",
      label: "PTH.NIMBLE.SAFE_REST",
      icon: "fas fa-moon",
      action: actor => actor.triggerRest?.({restType: "safe"}),
      hide: actor => actor.type !== "character" || typeof actor.triggerRest !== "function"
    },
    {
      key: "initiative",
      label: "PTH.NIMBLE.INITIATIVE",
      icon: "fas fa-swords",
      action: actor => actor.rollInitiativeToChat?.(),
      hide: actor => typeof actor.rollInitiativeToChat !== "function"
    },
    {
      key: "basicRoll",
      label: "PTH.NIMBLE.BASIC_ROLL",
      icon: "fas fa-dice",
      action: actor => new RollDialog(actor, prepareRolls(actor)).render(true),
      hide: actor => typeof actor.rollAbilityCheckToChat !== "function"
    }
  ];

  PTH.contextMenu = [
    equipmentContext(false),
    equipmentContext(true)
  ];

  PTH.filters = [
    actionFilter("PTH.NIMBLE.FILTER.FREE_ACTION", "fas fa-bolt", 0),
    actionFilter("PTH.NIMBLE.FILTER.ACTION_1", "fas fa-play", 1),
    actionFilter("PTH.NIMBLE.FILTER.ACTION_2", "fas fa-forward", 2),
    {
      label: "PTH.NIMBLE.FILTER.ACTION_3_PLUS",
      icon: "fas fa-forward-fast",
      filter: slot => actionCost(slot)?.quantity >= 3
    },
    {
      label: "PTH.NIMBLE.FILTER.REACTION",
      icon: "fas fa-reply",
      filter: slot => slot.slotType === "heroicAction"
        ? slot.actionType === "reaction"
        : actionCost(slot)?.isReaction === true
    },
    {
      label: "PTH.NIMBLE.FILTER.SPELL",
      icon: "fas fa-wand-magic-sparkles",
      filter: slot => (slot.slotType === "item" && slot.type === "spell")
        || (slot.slotType === "heroicAction" && slot.actionId === "spell")
    }
  ];

  PTH.health = {
    current: "system.attributes.hp.value",
    max: "system.attributes.hp.max",
    temp: "system.attributes.hp.temp",
    negative: false
  };
}

function isAutofillItem(item) {
  if (!ACTIVATABLE_TYPES.has(item.type) || typeof item.activate !== "function") return false;
  if (item.type === "spell") return true;

  const activation = item.system?.activation;
  const cost = activation?.cost;
  const hasActivation = cost?.type !== "none"
    || cost?.isReaction === true
    || (activation?.effects?.length ?? 0) > 0;

  if (item.type === "feature") return hasActivation;
  if (item.type === "monsterFeature") return item.system?.subtype === "action";
  return item.system?.objectType === "weapon" || hasActivation || isConsumable(item);
}

function isConsumable(item) {
  return item.type === "object" && item.system?.objectType === "consumable";
}

function actionCost(slot) {
  if (slot.slotType === "heroicAction" && slot.actionType === "action") {
    return {type: "action", quantity: 1, isReaction: false};
  }
  if (slot.slotType !== "item") return null;
  const cost = slot.system?.activation?.cost;
  return cost?.type === "action" ? cost : null;
}

function actionFilter(label, icon, quantity) {
  return {
    label,
    icon,
    filter: slot => {
      const cost = actionCost(slot);
      return cost?.isReaction !== true && cost?.quantity === quantity;
    }
  };
}

function equipmentContext(equipped) {
  return {
    label: equipped ? "PTH.UNEQUIP_ITEM" : "PTH.EQUIP_ITEM",
    icon: '<i class="fa-solid fa-shield-halved"></i>',
    visible: li => {
      const item = TokenHotbar.itemSlotFilled(li);
      return item?.type === "object"
        && item.system?.equipped === equipped
        && typeof item.toggleEquipment === "function";
    },
    onClick: (event, target) => {
      const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
      return item?.toggleEquipment?.();
    }
  };
}

async function dropHandler(dropped, index, section, actor) {
  if (!actor || dropped.type !== "HeroicAction") return;

  const slot = {
    slotType: "heroicAction",
    actionId: dropped.actionId,
    actionType: dropped.actionType,
    name: dropped.name,
    img: HEROIC_ACTION_ICONS[dropped.actionId]
  };
  if (!isHeroicActionSlot(slot)) return;

  await actor.update({[`flags.tokenHotbar.${section}.${index}`]: slot});
}

function isHeroicActionSlot(slot) {
  return typeof slot.actionId === "string"
    && Object.hasOwn(HEROIC_ACTION_ICONS, slot.actionId)
    && ["action", "reaction"].includes(slot.actionType)
    && typeof slot.name === "string";
}

function prepareRolls(actor) {
  const rolls = [[], []];

  for (const [key, label] of Object.entries(CONFIG.NIMBLE?.abilityScores ?? {})) {
    rolls[0].push({
      name: `${game.i18n.localize(label)} ${game.i18n.localize("PTH.BASIC_ROLL.CHECK")}`,
      roll: rollingActor => rollingActor.rollAbilityCheckToChat(key)
    });
  }

  for (const [key, label] of Object.entries(CONFIG.NIMBLE?.savingThrows ?? {})) {
    rolls[1].push({
      name: `${game.i18n.localize(label)} ${game.i18n.localize("PTH.BASIC_ROLL.SAVE")}`,
      roll: rollingActor => rollingActor.rollSavingThrowToChat(key)
    });
  }

  if (typeof actor.rollSkillCheckToChat === "function") {
    rolls.push([]);
    for (const [key, label] of Object.entries(CONFIG.NIMBLE?.skills ?? {})) {
      rolls[2].push({
        name: `${game.i18n.localize(label)} ${game.i18n.localize("PTH.BASIC_ROLL.CHECK")}`,
        roll: rollingActor => rollingActor.rollSkillCheckToChat(key)
      });
    }
  }

  return rolls;
}

function portraitOverlay(actor) {
  if (actor.statuses?.has("dead")) return statusOverlay("PTH.DEATH", "fa-skull", "#ff0000");
  if (actor.statuses?.has("dying")) return statusOverlay("PTH.NIMBLE.DYING", "fa-heart-crack", "#ff7b00");
  return "";
}

function statusOverlay(label, icon, color) {
  return `
    <div class="main-overlay" style="margin-top: 20px; padding: 2px;">
      <div style="display: flex; justify-content: center; align-items:center;" data-tooltip="${game.i18n.localize(label)}">
        <i class="fa-solid fa-5x ${icon}" style="margin: 0 3px; color: ${color}; text-shadow: -1px 0 #000, 0 1px #000, 1px 0 #000, 0 -1px #000;"></i>
      </div>
    </div>`;
}
