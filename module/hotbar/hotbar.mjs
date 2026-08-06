import { openTokenHotbarConfig } from "./token-hotbar-config.mjs";
import { overrideCoreKeybindActions } from '../configs/keybindings.mjs'

export default class TokenHotbar extends foundry.applications.ui.Hotbar { 

  static getSlot(index, sectionKey) {
    if (!ui.hotbar.showTokenHotbar) return;
    if (index == undefined || !sectionKey) return;
    const section = ui.hotbar.actor.flags.tokenHotbar[sectionKey];
    const slot = section[index];
    if (!slot) return;
    return slot;
  }

  static getItemFromSlot(index, sectionKey) {
    const slot = TokenHotbar.getSlot(index, sectionKey);
    if (slot.slotType !== "item") return false;
    const item = ui.hotbar.actor.items.get(slot.itemId);
    return item ?? false;
  }

  static slotFilled(li) {
    if (!li.classList?.contains("pth-slot")) return false;
    const dataset = li.dataset;
    const slot = TokenHotbar.getSlot(dataset.index, dataset.section);
    return slot ?? false;
  }

  static itemSlotFilled(li) {
    const slot = TokenHotbar.slotFilled(li);
    if (slot.slotType !== "item") return false;
    const item = ui.hotbar.actor.items.get(slot.itemId);
    return item ?? false;
  }

  constructor(options = {}) {
    super(options)
    this.tokenHotbar = game.settings.get("pazindor-token-hotbar", "tokenHotbar");
    this.lockHotbar = game.settings.get("pazindor-token-hotbar", "lockHotbar");
    this.original = false;

    const filterOptions = PTH.filters;
    if (filterOptions) {
      this.filter = {
        index: 0,
        icon: "fas fa-border-all",
        label: "PTH.FILTER.NONE",
        options: [
          {
            label: "PTH.FILTER.NONE",
            icon: "fas fa-border-all",
            filter: slot => true
          },
          {
            label: "PTH.FILTER.MACRO",
            icon: "fas fa-code",
            filter: slot => slot.slotType === "macro"
          },
          {
            label: "PTH.FILTER.ITEM",
            icon: "fas fa-suitcase",
            filter: slot => slot.slotType === "item"
          },
          ...PTH.filters
        ]
      }
    }

  }

  /** @override */
  static PARTS = {
    hotbar: {
      root: true,
      template: "modules/pazindor-token-hotbar/templates/hotbar.hbs"
    }
  };

  _initializeApplicationOptions(options) {
    const initialized = super._initializeApplicationOptions(options);
    initialized.actions.swap = this._onSwap;
    initialized.actions.lock = this._onLock;
    initialized.actions.config = this._onConfigTokenHotbar;
    initialized.actions.spendHP = () => this._handleDeltaHpChange(1, true);
    initialized.actions.regainHP = () => this._handleDeltaHpChange(1, false);
    initialized.actions.endTurn = this._onEndTurn;
    initialized.actions.filter = this._onFilterChange;
    initialized.actions.autofill = this._onAutofill;
    initialized.actions.original = this._onOriginal;
    initialized.actions.useSlot = this._onUseSlot;

    // DC20 specific actions
    initialized.actions.spendAP = () => this.actor.resources.ap.canSpend(1) && this.actor.resources.ap.spend(1);
    initialized.actions.regainAP = () => this.actor.resources.ap.regain(1);
    
    // Register system specific actions
    if (PTH.actions) {
      for (const action of PTH.actions) {
        initialized.actions[action.key] = (event) => action.action(this.actor, event);
      }
    }

    return initialized;
  }

  _attachFrameListeners() {
    super._attachFrameListeners();
    this.element.addEventListener("dblclick", this._onDoubleClick.bind(this));
    this.element.addEventListener("mousedown", this._onMouseDown.bind(this));
    this.element.addEventListener("mouseover", this._onHover.bind(this));
    this.element.addEventListener("mouseout", this._onHover.bind(this));
    this.element.addEventListener("change", this._onChange.bind(this));
  }

  _getContextMenuOptions() {
    const options = super._getContextMenuOptions();
    options[1].visible = li => !this.tokenHotbar;

    this._filterContextMenu(options);
    this._itemSlotContextMenu(options);
    
    return options;
  }
  // ================= CONTEXT MENU ===================
  _itemSlotContextMenu(options) {
    // Register system specific context menu options
    if (PTH.contextMenu) {
      for (const context of PTH.contextMenu) options.push(context);
    }

    // Register default settings
    options.push({
      label: "PTH.OPEN_CONFIG",
      icon: '<i class="fa-solid fa-pen-to-square"></i>',
      visible: li => TokenHotbar.slotFilled(li),
      onClick: (event, target) => this._onOpenSlotConfig(target.dataset.index, target.dataset.section)
    });
    options.push({
      label: "PTH.EMPTY_SLOT",
      icon: '<i class="fa-solid fa-xmark"></i>',
      visible: li => TokenHotbar.slotFilled(li),
      onClick: (event, target) => {
        const dataset = target.dataset;
        this.actor.update({[`flags.tokenHotbar.${dataset.section}.${dataset.index}`]: null});
      }
    });
  }

  _filterContextMenu(options) {
    if (!this.filter) return;

    const filters = this.filter.options;
    for (let i = 0; i < filters.length; i++) {
      const filter = filters[i];
      options.push({
        label: filter.label,
        icon: `<i class="${filter.icon}"></i>`,
        visible: button => button.classList.contains("filter-button"),
        onClick: () => this._onFilterChange(i)
      });
    }
  }

  // ================= CONTEXT MENU ===================

  // ==================== CONTEXT =====================
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const tokens = PDE.utils.getSelectedTokens();
    let token = null;
    if (tokens && tokens.length === 1) token = tokens[0];

    if (this.tokenHotbar && token) {
      await this._prepareTokenContext(context, token);
    }
    else {
      this.actorId = ""; 
      this.tokenId = "";
      this.showTokenHotbar = false;
    };
    context.filter = this.filter;
    context.tokenHotbar = this.tokenHotbar;
    context.locked = this.lockHotbar;
    context.showTokenHotbar = this.showTokenHotbar;
    return context;
  }

  _getActorFrom(token) {
    this.actorLink = token.document.actorLink;
    if (!this.actorLink && this.original) return game.actors.get(token.document.actorId);
    return token.actor;
  }

  async _prepareTokenContext(context, token) {
    this.showTokenHotbar = true;
    this.actor = this._getActorFrom(token);
    if (!this.actor) {
      this.showTokenHotbar = false;
      return;
    }

    let actorConfig = this.actor.flags.tokenHotbar;
    if (!actorConfig) {
      actorConfig = prepareTokenHotbarActorConfig();
      this.actor.update({["flags.tokenHotbar"]: actorConfig})
    }

    this.actorId = this.actor.id;
    this.tokenId = token.id;
    context.actor = this.actor;
    context.original = this.original;
    context.actorLink = this.actorLink;

    if (PTH.hideForActorType.includes(this.actor.type)) {
      this.showTokenHotbar = false;
      return;
    }

    const tokenHotbarSettings = game.settings.get("pazindor-token-hotbar", "tokenHotbarSettings");
    context.sectionA = this._prepareSectionSlots("sectionA", tokenHotbarSettings, actorConfig);
    context.sectionB = this._prepareSectionSlots("sectionB", tokenHotbarSettings, actorConfig);
    
    context.sectionARows = tokenHotbarSettings["sectionA"].rows;
    context.sectionBRows = tokenHotbarSettings["sectionB"].rows;
    context.effects = this._prepareEffects(tokenHotbarSettings.effects);

    context.img = tokenHotbarSettings["displayToken"] ? token.document.texture.src : this.actor.img;
    context.health = this._prepareHealth(actorConfig);
    context.resources = this._prepareResources(actorConfig);

    // Prepare Action Buttons
    context.actions = [];
    for (const original of PTH.actions) {
      const action = foundry.utils.deepClone(original);
      if (original.hide) action.hide = original.hide(this.actor);
      context.actions.push(action)
    }
    context.endTurnButton = this._isMyTurn();
    context.filter = this.filter;
    context.autofill = !!PTH.autofill;

    if (game.system.id === "dc20rpg") this._dc20SpecificContext(context);
    if (tokenHotbarSettings.overlay && PTH.portraitOverlay) context.portraitOverlay = PTH.portraitOverlay(this.actor);
  }

  _prepareHealth() {
    const maxHpPath = PTH.health.max;
    const currentHpPath = PTH.health.current;
    const tempHpPath = PTH.health.temp;

    const maxHP = PDE.utils.getValueFromPath(this.actor, maxHpPath);
    const storedHP = PDE.utils.getValueFromPath(this.actor, currentHpPath);
    const currentHP = PTH.health.reversed ? Math.max(maxHP - storedHP, 0) : storedHP;
    const tempHP = PDE.utils.getValueFromPath(this.actor, tempHpPath);
    let hpPercent = Math.ceil(100 * currentHP/maxHP);
    if (isNaN(hpPercent)) hpPercent = 0; 
    let tempPercent = Math.ceil(100 * (currentHP + tempHP)/maxHP);
    if (isNaN(tempPercent)) tempPercent = 0;

    return {
      percent: hpPercent,
      percentTemp: tempPercent,
      max: maxHP,
      current: currentHP,
      temp: tempHP,
      currentPath: currentHpPath,
      tempPath: tempHpPath
    }
  }

  _prepareResources(actorConfig) {
    if (actorConfig.resource1.path && actorConfig.resource2.path && actorConfig.resource3.path) {
      let content = "";
      content += this._resource(actorConfig.resource1, "resource-left-short");
      content += this._resource(actorConfig.resource3, "resource-middle");
      content += this._resource(actorConfig.resource2, "resource-right-short");
      return content;
    }
    if (actorConfig.resource1.path && actorConfig.resource2.path) {
      let content = "";
      content += this._resource(actorConfig.resource1, "resource-left");
      content += this._resource(actorConfig.resource2, "resource-right");
      return content;
    }
    if (actorConfig.resource1.path) {
      let content = "";
      content += this._resource(actorConfig.resource1, "resource-wide");
      return content;
    }
    return "";
  }

  _resource(resource, clazz) {
    let value = "";
    if (this.#isItemPath(resource.path)) {
      const [item, path] = this.#extractFromItemPath(resource.path);
      if (item) value = PDE.utils.getValueFromPath(item, path);
    }
    else {
      value = PDE.utils.getValueFromPath(this.actor, resource.path);
    }

    return `
      <div class="${clazz}">
        <input data-cType="actor-numeric" data-path="${resource.path}" type="number" value="${value}"
        data-dtype="Number" data-tooltip="${resource.label}" style="background: linear-gradient(to bottom, ${resource.color}, #161616);">
      </div>
    `;
  }

  _prepareSectionSlots(sectionKey, tokenHotbarSettings, actorConfig) {
    const section = actorConfig[sectionKey];
    const sc = tokenHotbarSettings[sectionKey];
    const size = sc.rows * sc.columns;

    const valid = this._validateSection(section, size, sectionKey);
    if (!valid) return [];

    const slots = [];
    for (let i = 0; i < size; i++) {
      let slot = section[i];
      if (slot?.slotType === "item") {
        slot = this._prepareItemSlot(slot, tokenHotbarSettings);
      }
      this._runFilter(slot);
      this._marker(slot);
      slots[i] = slot || {filterOut: true}
      slots[i].slotKeybind = this._slotKeybind(i, sectionKey);
    }
    return slots;
  }

  _validateSection(section, size, sectionKey) {
    // We need to remove slots if items/macros were deleted
    const updateData = {};
    let valid = true;
    for (let i = 0; i < size; i++) {
      const slot = section[i];
      if (!slot) continue;

      const obj = fromUuidSync(slot.uuid);
      if (!obj) {
        valid = false;
        updateData[`flags.tokenHotbar.${sectionKey}.${i}`] = null;
      }
    }

    if (valid === false) this.actor.update(updateData);
    return valid;
  }

  _prepareItemSlot(slot, tokenHotbarSettings) {
    const original = this.actor.items.get(slot.itemId);
    const item = original ? foundry.utils.deepClone(original) : null;
    this._chargesAndQuantity(item, tokenHotbarSettings);
    item.slotType = "item";
    return item;
  }

  _runFilter(slot) {
    if (!slot) return;
    if (!this.filter) return;
    const selected = this.filter.options[this.filter.index];
    slot.filterOut = !selected.filter(slot);
  }

  _marker(slot) {
    if (!slot) return;
    if (!PTH.generateMarker) return;
    slot.marker = PTH.generateMarker(slot);
  }

  _chargesAndQuantity(item, tokenHotbarSettings) {
    if (PTH.getItemCharges) {
      const charges = PTH.getItemCharges(item);
      if (charges != null && tokenHotbarSettings.showCharges) item.showCharges = charges;
      else delete item.showCharges;
    }

    if (PTH.getItemQuantity) {
      const quantity = PTH.getItemQuantity(item);
      if (quantity != null && tokenHotbarSettings.showQuantity) item.showQuantity = quantity;
      else delete item.showQuantity;
    }
  }

  _slotKeybind(index, sectionKey) {
    const section = sectionKey === "sectionA" ? "A" : "B";
    const keybind = game.keybindings.get("pazindor-token-hotbar", `tokenHotbar${section}${index}`)[0];
    if (!keybind) return null;

    let humanized = foundry.applications.sidebar.apps.ControlsConfig.humanizeBinding(keybind);
    humanized = humanized.replace("Control", "Ctrl");
    return humanized;
  }

  _prepareEffects(effectsConfig) {
    const enabled = [];
    const disabled = [];
    const enabledByImage = new Map();
    const disabledByImage = new Map();
    this.actor.allApplicableEffects()
        .filter(effect => effect.isTemporary || effect.showIcon === CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS)
        .forEach(effect => {
          const effects = effect.disabled ? disabled : enabled;
          const effectsByImage = effect.disabled ? disabledByImage : enabledByImage;
          const stackedEffect = effectsByImage.get(effect.img);

          if (stackedEffect) {
            stackedEffect.hotbarStack = (stackedEffect.hotbarStack ?? 1) + 1;
          } else {
            delete effect.hotbarStack;
            effectsByImage.set(effect.img, effect);
            effects.push(effect);
          }
        });
    const data = {
      position: effectsConfig.position,
      enabled: enabled,
      disabled: disabled,
      rowSize: effectsConfig.rowSize,
    }
    return data;
  }

  _isMyTurn() {
    if (!this.actor.inCombat) return false;

    const combatant = game.combat.combatant;
    if (!combatant) return false;
    
    const token = this.actor.getActiveTokens()[0];
    if (token) combatant.tokenId === token.id;
    return combatant.actorId === this.actor.id;
  }

  _dc20SpecificContext(context) {
    context.isDc20 = true;
    context.help = this.actor.help.active;
  }
  // ==================== CONTEXT =====================

  // ==================== ACTIONS =====================
  _onUseSlot(event, target) {
    const dataset = target.dataset;
    this.useSlot(dataset.index, dataset.section, event);
  }

  useSlot(index, section, event) {
    const slot = TokenHotbar.getSlot(index, section);
    if (slot) PTH.handleSlotUse(slot, {event: event});
  }

  _onMouseDown(event) {
    if (event.button === 0) this._onLeftClick(event);
    if (event.button === 1) this._onMiddleClick(event);
    if (event.button === 2) this._onRightClick(event);
  }

  _onLeftClick(event) {
    if (event.target.classList.contains("effect-img")) {
      const dataset = event.target.dataset;
      const effect = this._getEffect(dataset.effectId);
      if (effect) {
        if (game.system.id === "dc20rpg") {
          if (event.shiftKey) effect.runManualEvent();
          else if (effect.disabled) effect.enable();
          else effect.disable();
        }
        else effect.update({disabled: !effect.disabled});
      }
    }
  }

  _onMiddleClick(event) {
    const dataset = event.target.dataset;
    if (event.target.classList.contains("pth-slot")) {
      this._onOpenSlotConfig(dataset.index, dataset.section)
    }
    if (event.target.classList.contains("effect-img")) {
      const effect = this._getEffect(dataset.effectId);
      if (effect) effect.sheet.render(true);
    }
  }

  async _onRightClick(event) {
    const dataset = event.target.dataset;

    if (event.target.classList.contains("effect-img")) {
      const confirmed = await PDE.InputDialog.confirm(game.i18n.localize("PTH.EFFECT_DELETE"));
      if (!confirmed) return;
      const effect = this._getEffect(dataset.effectId);
      if (effect) effect.delete();
    }
    if (event.target.classList.contains('help-dice') || event.target.parentElement.classList.contains('help-dice')) {
      let key = event.target.dataset?.key;
      if (!key) key = event.target.parentElement.dataset?.key;
      const confirmed = await PDE.InputDialog.confirm(game.i18n.localize("PTH.DC20.HELP_DICE_DELETE"));
      if (confirmed) this.actor.help.clear(key);
    }
  }

  _onOpenSlotConfig(index, sectionKey) {
    const slot = TokenHotbar.getSlot(index, sectionKey);
    if (!slot) return;

    if (slot.slotType === "item") {
      const item = ui.hotbar.actor.items.get(slot.itemId);
      if (item) item.sheet.render(true);
    }
    else if (slot.slotType === "macro") {
      fromUuid(slot.uuid).then(macro => macro.sheet.render(true))
    }
    else {
      if (!PTH.customSlotConfigHandler) return;
      PTH.customSlotConfigHandler(slot, this.actor);
    }
  }

  _getEffect(effectId) {
    return this.actor.allApplicableEffects().find(effect => effect.id === effectId);;
  }

  _onDoubleClick(event) {
    if (!event.target.classList.contains("char-img")) return;
    if (this.actor) this.actor.sheet.render(true);
  }

  async _onChange(event) {
    const target = event.target;
    const dataset = target.dataset;
    const cType = dataset.ctype;
    const path = dataset.path;
    const value = parseInt(target.value);

    const currentHpPath = PTH.health.current;
    if (cType === "actor-numeric") {
      const deltaAdd = target.value.startsWith("+");
      const deltaSub = target.value.startsWith("-");
      if (path === currentHpPath && (deltaAdd || deltaSub)) {
        if (deltaAdd) return this._handleDeltaHpChange(value, false);
        if (deltaSub) return this._handleDeltaHpChange(Math.abs(value), true);
      }

      if (path === currentHpPath && PTH.health.reversed && !isNaN(value)) {
        const max = foundry.utils.getProperty(this.actor, PTH.health.max);
        return this.actor.update({[path]: Math.clamp(max - value, 0, max)});
      }

      if (!isNaN(value)) {
        // Handle Item update
        if (this.#isItemPath(path)) {
          const [item, itemPath] = this.#extractFromItemPath(path);
          if (item) item.update({[itemPath]: value});
        }
        // Handle actor update
        else {
          await this.actor.update({[path]: value});
        }
      }
    }
    this.render();
  }
  
  _onSwap(event, target) {
    this.tokenHotbar = !this.tokenHotbar;
    game.settings.set("pazindor-token-hotbar", "tokenHotbar", this.tokenHotbar);
    this.render();
  }

  _onLock(event, target) {
    this.lockHotbar = !this.lockHotbar;
    game.settings.set("pazindor-token-hotbar", "lockHotbar", this.lockHotbar);
    this.render();
  }

  _onConfigTokenHotbar(event, target) {
    if (this.actor) openTokenHotbarConfig(this.actor);
  }

  _handleDeltaHpChange(value, subtract) {
    if (!this.actor) return;
    
    const maxHpPath = PTH.health.max;
    const currentHpPath = PTH.health.current;
    const tempHpPath = PTH.health.temp;
    const negativeHealth = PTH.health.negative;
    if (!currentHpPath || !maxHpPath) return;

    const current = foundry.utils.getProperty(this.actor, currentHpPath);
    const max = foundry.utils.getProperty(this.actor, maxHpPath);
    const temp = foundry.utils.getProperty(this.actor, tempHpPath);

    if (PTH.health.reversed) {
      const delta = subtract ? value : -value;
      return this.actor.update({[currentHpPath]: Math.clamp(current + delta, 0, max)});
    }

    if (subtract) {
      if (temp) {
        this.actor.update({[tempHpPath]: Math.max(temp - value, 0)});
        value -= temp;
      }
      if (value > 0) {
        const newValue = negativeHealth ? current - value : Math.max(current - value, 0);
        this.actor.update({[currentHpPath]: newValue});
      }
    }
    else {
      this.actor.update({[currentHpPath]: Math.min(current + value, max)});
    }
  }

  async _onEndTurn(event, target) {
    await game.combat.nextTurn();
    this.render();
  }

  _onFilterChange(index) {
    let newIndex = isNaN(index) ? this.#nextFilterIndex() : index;

    const newFilter = this.filter.options[newIndex];
    this.filter.index = newIndex;
    this.filter.icon = newFilter.icon,
    this.filter.label = newFilter.label,
    this.render();
  }

  #nextFilterIndex() {
    const max = this.filter.options.length;
    const index = this.filter.index;

    if (index + 1 >= max) return 0;
    return index + 1;
  }

  async _onAutofill() {
    if (!PTH.autofill) return;
    const items = await PTH.autofill(this.actor);
    if (!items || items.length === 0) return;

    await this._clearSection(this.actor.flags.tokenHotbar.sectionA, "sectionA");
    await this._clearSection(this.actor.flags.tokenHotbar.sectionB, "sectionB");

    const tokenHotbarSettings = game.settings.get("pazindor-token-hotbar", "tokenHotbarSettings");
    const sca = tokenHotbarSettings.sectionA;
    const scb = tokenHotbarSettings.sectionB;
    const size = {
      A: sca.rows * sca.columns,
      B: scb.rows * scb.columns
    }
    const updateData = {
      sectionA: {},
      sectionB: {}
    };

    let section = size.A >= size.B ? "A" : "B";
    const full = {
      A: size.A === 0,
      B: size.B === 0
    }
    let counter = 0;
    for (const item of items) {
      if (counter > size[section]) {
        full[section] = true;
        if (section === "A" && !full.B) {
          section = "B";
          counter = 0;
        }
        else if (section === "B" && !full.A) {
          section = "A";
          counter = 0;
        }
        else {
          break;
        }
      }
      updateData[`section${section}`][counter] = {
        slotType: "item",
        itemId: item.id,
        name: item.name,
        img: item.img,
        uuid: item.uuid
      };
      counter++;
    }

    await this.actor.update({["flags.tokenHotbar"]: updateData});
  }

  async _clearSection(section, sectionKey) {
    const updateData = {}
    for (const key of Object.keys(section)) {
      updateData[`flags.tokenHotbar.${sectionKey}.${key}`] = null;
    }
    await this.actor.update(updateData);
  }

  _onOriginal() {
    this.original = !this.original; 
    this.render()
  }

  // ==================== ACTIONS =====================
  async _onRender(context, options) {
    if (context.tokenHotbar && context.showTokenHotbar) {
      this.element.classList.add("token-hotbar");
    }
    await super._onRender(context, options);

    if (context.tokenHotbar && context.showTokenHotbar) {
      // Override Keybind Actions
      overrideCoreKeybindActions();

      // Add tooltip
      this.element.appendChild(PDE.TooltipCreator.getTooltipHtml());

      // Override drop behavior
      if (this.lockHotbar) return;
      new foundry.applications.ux.DragDrop.implementation({
        dragSelector: ".slot.full, .help-dice",
        dropSelector: ".slot",
        callbacks: {
          dragstart: this._onDragStart.bind(this),
          drop: this._onDropOnTokenHotbar.bind(this)
        }
      }).bind(this.element);
    }
  }

  // ==================== CURSOR =====================
  async _onHover(event) {
    const target = this._getHoverTarget(event.target);
    const dataset = target.dataset;
    const hover = dataset.hover;

    if (hover === "tooltip") {
      const html = $(this.element);
      // Hide tooltip when hovering out or context menu is open
      if (event.type !== "mouseover" || ui.context) {
        PDE.TooltipCreator.hideTooltip(event, html);
        return;
      }

      // Show tooltip
      let object;
      if (dataset.section) {          // Get section slot
        const slot = TokenHotbar.getSlot(dataset.index, dataset.section);
        if (!slot) return;

        if (slot.slotType === "item") {
          object = ui.hotbar.actor.items.get(slot.itemId);
        }
        else {
          object = await fromUuid(slot.uuid);
          dataset.header = slot.name;
          dataset.img = slot.img;
          if (slot.description) dataset.description = slot.description;
        }
      }   
      else if (dataset.effectId)  {   // Get effect
        object = this._getEffect(dataset.effectId);
      }                        
      else {                          // Get from uuid
        object = await fromUuid(dataset.uuid);  
      }
      if (!object) return;

      const left = target.offsetLeft - 225;
      const bottom = dataset.effectId ? event.currentTarget.offsetHeight + 30
                      : target.parentElement.offsetHeight + 30

      const position = {
        maxHeight: "500px",
        minWidth: "500px",
        left: `${left}px`, 
        bottom: `${bottom}px`,
        top: ""
      }
      const options = {position: position};
      if (dataset.header) options.header = dataset.header;
      if (dataset.img) options.img = dataset.img;
      if (dataset.description) options.description = dataset.description;

      PDE.TooltipCreator.showTooltipFor(object, event, html, options) 
    }
  }

  _getHoverTarget(element) {
    if (element.id === "hotbar" || !element.parentElement) return element;
    if (element.dataset.hover) return element;
    return this._getHoverTarget(element.parentElement);
  }

  async _onDropOnTokenHotbar(event) {
    event.preventDefault();
    const dataset = event.target.dataset;
    const index = dataset.index;
    const section = dataset.section;
    if (!index || !section) return;

    const droppedData  = event.dataTransfer.getData('text/plain');
    if (!droppedData) return;
    const droppedObject = JSON.parse(droppedData);
    if (!droppedObject) return;

    switch (droppedObject.type) {
      case "Item":  await this._onDropItem(droppedObject, index, section); break;
      case "Macro": await this._onDropMacro(droppedObject, index, section); break;
      case "Slot":  await this._onDropSlot(droppedObject, index, section); break;
      default:      await this._onDropOther(droppedObject, index, section); // Handled by system
    }
  }

  async _onDropOther(dropped, index, section) {
    if (!PTH.customDropHandler) return;
    await PTH.customDropHandler(dropped, index, section, this.actor);
  }

  async _onDropItem(dropped, index, section) {
    const item = await fromUuid(dropped.uuid);
    if (!item) return;
    this.actor.update({[`flags.tokenHotbar.${section}.${index}`]: {
      slotType: "item",
      img: item.img,
      name: item.name,
      uuid: dropped.uuid,
      itemId: item.id
    }});
  }

  async _onDropMacro(dropped, index, section) {
    const macro = await fromUuid(dropped.uuid);
    if (!macro) return;
    this.actor.update({[`flags.tokenHotbar.${section}.${index}`]: {
      slotType: "macro",
      img: macro.img,
      name: macro.name,
      uuid: dropped.uuid,
    }});
  }

  async _onDropSlot(dropped, index, section) {
    this.actor.update({[`flags.tokenHotbar.${section}.${index}`]: dropped.slotData});
  }

  _onDragStart(event) {
    if (event.target.classList.contains('help-dice')) this._onDragHelpDice(event);
    else if (event.target.classList.contains('pth-slot')) this._onDragSlot(event);
  }

  _onDragSlot(event) {
    const dataset = event.target.dataset;
    const index = dataset.index;
    const sectionKey = dataset.section;
    const slotData = TokenHotbar.getSlot(index, sectionKey);
    if (!slotData) return;

    const dragData = {
      type: "Slot",
      slotData: slotData
    }

    event.dataTransfer.setData("text/plain", JSON.stringify(dragData));
    this.actor.update({[`flags.tokenHotbar.${sectionKey}.${index}`]: null});
  }

  _onDragHelpDice(event) {
    const dataset = event.target.dataset;
    const key = dataset.key;

    const helpDice = this.actor.help.active[key];
    if (helpDice) {
      const dto = {
        key: key,
        formula: helpDice.formula,
        type: "help",
        actorId: this.actorId,
        tokenId: this.tokenId,
      }
      event.dataTransfer.setData("text/plain", JSON.stringify(dto));
    }
  }
  // ==================== CURSOR =====================

  #isItemPath(path) {
    return path.startsWith("ITEM#");
  }

  #extractFromItemPath(itemPath) {
    const [marker, itemId, path] = itemPath.split("#");
    const item = this.actor.items.get(itemId);
    return [item, path];
  }
}

function prepareTokenHotbarActorConfig() {
  return {
    sectionA: {},
    sectionB: {},
    resource1: {
      color: game.settings.get("pazindor-token-hotbar", "resource1Color"),
      path: game.settings.get("pazindor-token-hotbar", "resource1Path"),
      label: game.settings.get("pazindor-token-hotbar", "resource1Name")
    },
    resource2: {
      color: game.settings.get("pazindor-token-hotbar", "resource2Color"),
      path: game.settings.get("pazindor-token-hotbar", "resource2Path"),
      label: game.settings.get("pazindor-token-hotbar", "resource2Name")
    },
    resource3: {
      color: game.settings.get("pazindor-token-hotbar", "resource3Color"),
      path: game.settings.get("pazindor-token-hotbar", "resource3Path"),
      label: game.settings.get("pazindor-token-hotbar", "resource3Name")
    },
  }
}
