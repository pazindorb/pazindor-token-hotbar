import TokenHotbar from "../hotbar/hotbar.mjs";

export function dc20Config() {
  game.modules.get("pazindor-token-hotbar").title = "Token Hotbar"

  PTH.hideForActorType = ["storage"];
  PTH.portraitOverlay = portraitOverlay;

  PTH.handleSlotUse = (slot, options) => {
    switch (slot.slotType) {
      case "item":
        const item = ui.hotbar.actor.items.get(slot.itemId);
        const event = options?.event || {};
        if (item) item.roll({quickRoll: event.shiftKey});
        break;

      case "macro":
        fromUuid(slot.uuid).then(macro => macro.execute());
        break;
    }
  };
  PTH.getItemCharges = (item) => {
    const charges = item.system.costs?.charges;
    if (!charges?.maxChargesFormula) return null;
    return charges.current;
  }
  PTH.getItemQuantity = (item) => {
    const quantity = item.system.quantity;
    if (quantity == null) return null;
    if (quantity !== 1) return quantity;
    if (item.type === "consumable") return quantity; // For consumable always return quantity
  }
  PTH.generateMarker = (slot) => {
    if (slot.slotType === "item") {
      let marker = "";
      
      // Reaction
      if (slot.system?.isReaction) marker += '<i class="fa-solid fa-reply"></i>'
      
      // Action
      if (slot.isAttack) marker += '<i class="fa-solid fa-sword"></i>'
      if (slot.isCheck && slot.system.check.checkKey === "mar") marker += '<i class="fa-solid fa-hand-fist"></i>'
      if (slot.isCheck && slot.system.check.checkKey === "spe") marker += '<i class="fa-solid fa-hat-wizard"></i>'
      if (slot.isCheck && !["mar", "spe"].includes(slot.system.check.checkKey)) marker += '<i class="fa-solid fa-books"></i>'

      // Equipped
      if (slot.equipped) {
        const attuned = slot.system?.statuses?.attuned ? 'style="color: #ddc12b"' : ''
        marker += `<i class="fa-solid fa-shield" ${attuned}></i>`;
      }
      
      return marker;
    }
  }
  PTH.autofill = async (actor, options) => {
    const config = {
      message: game.i18n.localize("PTH.DC20.AUTOFILL"), 
      confirmLabel: game.i18n.localize("PTH.DC20.AUTOFILL_FAV"),
      denyLabel: game.i18n.localize("PTH.DC20.AUTOFILL_ACT")
    }
    const favorities = await PDE.InputDialog.open("confirm", config);

    const itemsToAdd = [];
    for (const item of actor.items) {
      if (favorities) {
        if (item.flags?.dc20rpg?.favorite) itemsToAdd.push(item);
      }
      else {
        const isAction = item.system.actionType;
        const nonBasic = item.type !== "basicAction";
        if (isAction && nonBasic) itemsToAdd.push(item);
      }
    }
    return itemsToAdd;
  };
  PTH.collectResourcePaths = (actor) => {
    const res = actor.system.resources;
    if (!res) return {};

    const resources = {};
    // Basic Resources
    if (res.stamina) resources["system.resources.stamina.value"] = res.stamina.label;
    if (res.mana) resources["system.resources.mana.value"] = res.mana.label;
    if (res.grit) resources["system.resources.grit.value"] = res.grit.label;
    if (res.restPoints) resources["system.resources.restPoints.value"] = res.restPoints.label;

    // Custom Resources
    Object.entries(res.custom).forEach(([key, resource]) =>  resources[`system.resources.custom.${key}.value`] = resource.label);

    // Item charges
    for (const item of actor.items) {
      if (item.system?.costs?.charges?.maxChargesFormula) {
        resources[`ITEM#${item._id}#system.costs.charges.current`] = item.name;
        
      }
    }
    return resources;
  }
  
  PTH.actions = [
    {
      key: "rest",
      label: "PTH.DC20.REST",
      icon: "fas fa-campground",
      action: (actor, options) => actor.rest()
    },
    {
      key: "move",
      label: "PTH.DC20.MOVE_ACTION",
      icon: "fas fa-shoe-prints",
      action: (actor, options) => {if (actor.resources.ap.checkAndSpend(1)) actor.moveAction()}
    },
    {
      key: "movePoints",
      label: "PTH.DC20.MOVE_POINTS",
      valuePath: "system.movePoints"
    },
    {
      key: "help",
      label: "PTH.DC20.HELP_ACTION",
      icon: "fas fa-handshake-angle",
      action: (actor, options) => {if (actor.resources.ap.checkAndSpend(1)) actor.help.grantDice()}
    },
    {
      key: "basicAction",
      label: "PTH.DC20.BASIC_ACTIONS",
      icon: "fas fa-dice-d6",
      action: (actor, options) => DC20.dialog.ActionSelect.open(actor)
    },
    {
      key: "basicRoll",
      label: "PTH.DC20.BASIC_ROLL",
      icon: "fas fa-dice",
      action: (actor, options) => DC20.dialog.RollSelect.open(actor, {basic: true, save: true, attribute: true, skill: true, trade: true})
    },
    {
      key: "handleSustain",
      label: "PTH.DC20.SUSTAIN",
      icon: "fas fa-recycle",
      action: (actor, options) => DC20.dialog.SustainManager.open(actor),
      hide: (actor) => !actor.sustains
    },
    {
      key: "heldAction",
      label: "PTH.DC20.HELD_ACTION",
      icon: "fas fa-hand-holding-star",
      action: (actor, options) => actor.heldAction.trigger(),
      hide: (actor) => !actor.heldAction?.isHeld
    },
  ]

  PTH.contextMenu = [
    {
      label: "PTH.DC20.RUN_MACRO",
      icon: '<i class="fa-solid fa-code"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item) return false;
        return item?.hasMacroForTrigger("onDemand", true);
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.callMacro("onDemand");
      }
    },
    {
      label: "PTH.DC20.TOGGLE_ON",
      icon: '<i class="fa-solid fa-toggle-on"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item?.toggleable) return false;
        return !item.toggledOn;
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.toggle({forceOn: true});
      }
    },
    {
      label: "PTH.DC20.TOGGLE_OFF",
      icon: '<i class="fa-solid fa-toggle-on"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item?.toggleable) return false;
        return item.toggledOn;
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.toggle({forceOff: true});
      }
    },
    {
      label: "PTH.EQUIP_ITEM",
      icon: '<i class="fa-solid fa-shield-halved"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item?.system?.inventory) return false;
        return !item.equipped;
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.equip({forceEquip: true});
      }
    },
    {
      label: "PTH.UNEQUIP_ITEM",
      icon: '<i class="fa-solid fa-shield-halved"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item?.system?.inventory) return false;
        return item?.equipped;
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.equip({forceUneqip: true});
      }
    },
    {
      label: "PTH.ATTUNE_ITEM",
      icon: '<i class="fa-solid fa-hat-wizard"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item?.system?.properties?.attunement?.active) return false;
        return !item.system.statuses.attuned;
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.update({["system.statuses.attuned"]: true})
      }
    },
    {
      label: "PTH.UNATTUNE_ITEM",
      icon: '<i class="fa-solid fa-hat-wizard"></i>',
      visible: li => {
        const item = TokenHotbar.itemSlotFilled(li);
        if (!item?.system?.properties?.attunement?.active) return false;
        return item.system.statuses.attuned;
      },
      onClick: (event, target)  => {
        const item = TokenHotbar.getItemFromSlot(target.dataset.index, target.dataset.section);
        item.update({["system.statuses.attuned"]: false})
      }
    },
  ]

  PTH.filters = [
    {
      label: "PTH.DC20.FILTER.REACTION",
      icon: "fas fa-reply",
      filter: slot => slot?.system?.isReaction
    },
    {
      label: "PTH.DC20.FILTER.ATTACK",
      icon: "fas fa-sword",
      filter: slot => slot?.isAttack
    },
    {
      label: "PTH.DC20.FILTER.MARTIAL_CHECK",
      icon: "fas fa-hand-fist",
      filter: slot => slot?.isCheck && slot?.system?.check?.checkKey === "mar"
    },
    {
      label: "PTH.DC20.FILTER.SPELL_CHECK",
      icon: "fas fa-hat-wizard",
      filter: slot => slot?.isCheck && slot?.system?.check?.checkKey === "spe"
    },
    {
      label: "PTH.DC20.FILTER.OTHER_CHECK",
      icon: "fas fa-books",
      filter: slot => slot?.isCheck && !["mar", "spe"].includes(slot?.system?.check?.checkKey)
    },
  ]

  PTH.health = {
    current: "system.resources.health.current",
    max: "system.resources.health.max",
    temp: "system.resources.health.temp",
    negative: true
  }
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