import TokenHotbar from "../hotbar/hotbar.mjs";
import { RollDialog } from "../hotbar/roll-dialog.mjs";

export function daggerheartConfig() {
  PTH.hideForActorType = ["party", "environment", "companion", "npc"];
  PTH.portraitOverlay = portraitOverlay;

  PTH.handleSlotUse = (slot, options) => {
    switch (slot.slotType) {
      case "item": 
        const item = ui.hotbar.actor.items.get(slot.itemId);
        if (item) item.use(options?.event ?? {});
        break;

      case "macro":
        return fromUuid(slot.uuid).then(macro => macro?.execute());
    }
  };

  PTH.generateMarker = slot => {
    if (slot.slotType !== "item") return;

    let marker = "";
    const featureForm = slot.system?.featureForm;
    if (featureForm === "action") marker += '<i class="fa-solid fa-play"></i>';
    else if (featureForm === "reaction") marker += '<i class="fa-solid fa-reply"></i>';
    else if (getActionTypes(slot).has("action")) marker += '<i class="fa-solid fa-play"></i>';

    if (["weapon", "armor"].includes(slot.type) && slot.system?.equipped) {
      marker += '<i class="fa-solid fa-shield"></i>';
    }
    return marker;
  };

  PTH.autofill = actor => actor.items.filter(item => {
    const actions = item.system?.actionsList;
    return (actions?.size ?? actions?.length ?? 0) > 0;
  });

  PTH.actions = [
    {
      key: "shortRest",
      label: "PTH.DAGGERHEART.SHORT_REST",
      icon: "fas fa-utensils",
      action: actor => openDowntime(actor, true),
      hide: actor => !canUseDowntime(actor)
    },
    {
      key: "longRest",
      label: "PTH.DAGGERHEART.LONG_REST",
      icon: "fas fa-bed",
      action: actor => openDowntime(actor, false),
      hide: actor => !canUseDowntime(actor)
    },
    {
      key: "basicRoll",
      label: "PTH.DAGGERHEART.TRAIT_ROLL",
      icon: "fas fa-dice-d12",
      action: actor => new RollDialog(actor, prepareTraitRolls()).render(true),
      hide: actor => actor.type !== "character"
    },
    {
      key: "reactionRoll",
      label: "PTH.DAGGERHEART.REACTION_ROLL",
      icon: "fas fa-reply",
      action: (actor, event) => rollAdversaryReaction(actor, event),
      hide: actor => actor.type !== "adversary"
    },
    {
      key: "deathMove",
      action: actor => openDeathMove(actor),
      hide: () => true
    }
  ];

  PTH.contextMenu = [
    equipmentContext(false),
    equipmentContext(true)
  ];

  PTH.filters = [
    {
      label: "PTH.DAGGERHEART.FILTER.ACTION",
      icon: "fas fa-play",
      filter: slot => slot?.system?.featureForm === "action" ||
        (!slot?.system?.featureForm && getActionTypes(slot).has("action"))
    },
    {
      label: "PTH.DAGGERHEART.FILTER.REACTION",
      icon: "fas fa-reply",
      filter: slot => slot?.system?.featureForm === "reaction"
    },
    {
      label: "PTH.DAGGERHEART.FILTER.DOMAIN_CARD",
      icon: "fas fa-cards-blank",
      filter: slot => slot.slotType === "item" && slot.type === "domainCard"
    }
  ];

  PTH.health = {
    current: "system.resources.hitPoints.value",
    max: "system.resources.hitPoints.max",
    temp: "",
    negative: false,
    reversed: true
  };
}

function getActionTypes(item) {
  if (item?.slotType !== "item") return new Set();
  const actions = item.system?.actionsList ?? item.system?.actions ?? [];
  return new Set(Array.from(actions, action => action.actionType).filter(Boolean));
}

function equipmentContext(equipped) {
  return {
    label: equipped ? "PTH.UNEQUIP_ITEM" : "PTH.EQUIP_ITEM",
    icon: '<i class="fa-solid fa-shield-halved"></i>',
    visible: li => {
      const item = TokenHotbar.itemSlotFilled(li);
      return ["weapon", "armor"].includes(item?.type) && item.system.equipped === equipped;
    },
    onClick: (event, target) => {
      const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
      return item?.update({"system.equipped": !equipped});
    }
  };
}

function canUseDowntime(actor) {
  return actor.type === "character"
    && typeof game.system.api?.applications?.dialogs?.Downtime === "function";
}

function openDowntime(actor, shortRest) {
  const Downtime = game.system.api?.applications?.dialogs?.Downtime;
  if (!Downtime) return;
  return new Downtime(actor, shortRest).render({force: true});
}

function openDeathMove(actor) {
  const DeathMove = game.system.api?.applications?.dialogs?.DeathMove;
  if (!DeathMove || !actor.system?.deathMoveViable) return;
  return new DeathMove(actor).render({force: true});
}

function prepareTraitRolls() {
  const traits = Object.entries(CONFIG.DH?.ACTOR?.abilities ?? {});
  return [traits.map(([key, trait]) => ({
    name: game.i18n.localize(trait.label ?? key),
    roll: (rollingActor, event) => rollingActor.rollTrait(key, {event})
  }))];
}

function rollAdversaryReaction(actor, event) {
  return actor.diceRoll({
    event,
    title: game.i18n.localize("DAGGERHEART.GENERAL.reactionRoll"),
    headerTitle: game.i18n.localize("DAGGERHEART.ACTORS.Adversary.adversaryReactionRoll.headerTitle"),
    roll: {type: "trait"},
    actionType: "reaction",
    hasRoll: true,
    data: actor.getRollData()
  });
}

function portraitOverlay(actor) {
  if (actor.statuses.has("dead")) {
    let content = '<div class="main-overlay" style="margin-top: 20px; padding: 2px;">';
    content += `<div style="display: flex; justify-content: center; align-items:center;" data-tooltip="${game.i18n.localize('PTH.DEATH')}">`
    content += '<i class="fa-solid fa-5x fa-skull" style="margin: 0px 3px; color: #ff0000; text-shadow: -1px 0 #000000, 0 1px #000000, 1px 0 #000000, 0 -1px #000000;"></i>'
    content += '</div>';
    content += '</div>';
    return content;
  }

  if (actor.system.deathMoveViable) {
    let content = '<div class="main-overlay" style="margin-top: 20px; padding: 2px;" data-action="deathMove">';
    content += `<div style="display: flex; justify-content: center; align-items:center;" data-tooltip="${game.i18n.localize('PTH.DAGGERHEART.DEATH_MOVE')}">`
    content += '<i class="fa-solid fa-5x fa-hand-holding-skull" style="margin: 0px 3px; color: #71e605; text-shadow: -1px 0 #000000, 0 1px #000000, 1px 0 #000000, 0 -1px #000000; cursor:pointer;"></i>'
    content += '</div>';
    content += '</div>';
    return content;
  }

  return "";
}
