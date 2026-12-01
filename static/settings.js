"use strict";
// Settings: for the owner, the bots (make one from a preset, its picture, model, where it lives, who may use it);
// your account (password, where you're signed in, theme, language, sign out), your computers (add one with a pairing
// code, rename, its policy, remove) and, for the owner, the household's accounts.
(() => {
  const $ = (selector) => document.querySelector(selector);
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  // the page's words (static/i18n.js), looked up as each tab is drawn
  const i18n = window.hubI18n;
  const t = i18n.t;
  const roleName = (role) => (role === "owner" || role === "member" ? t(`role.${role}`) : role);
  const state = () => window.hubState;
  const toast = (text) => window.hubToast?.(text);
  let tab = "account";
  let pairing = null; // { code, name, expires } just made

  async function api(route, payload) {
    const response = await fetch(route, payload === undefined ? { headers: i18n.headers() } : {
      method: "POST", headers: i18n.headers({ "Content-Type": "application/json" }), body: JSON.stringify(payload),
    });
    const answer = await response.json().catch(() => ({}));
    if (response.status === 401) { location.href = "login"; throw new Error("signed out"); }
    if (!response.ok) throw new Error(answer.error || t("error.refused", { status: response.status }));
    return answer;
  }
  const field = (label, input) => { const row = make("label", "field"); row.append(make("span", "field-label", label), input); return row; };
  const textInput = (type, name, placeholder = "", auto = "off") => {
    const input = make("input");
    Object.assign(input, { type, name, placeholder, autocomplete: auto });
    return input;
  };
  const button = (label, style, action) => {
    const node = make("button", `small-button${style ? ` is-${style}` : ""}`, label);
    node.type = "button";
    node.onclick = action;
    return node;
  };
  const ago = (seconds) => {
    const minutes = Math.round((Date.now() / 1000 - seconds) / 60);
    if (minutes < 2) return t("ago.justNow");
    if (minutes < 120) return t("ago.minutes", { count: minutes });
    const hours = Math.round(minutes / 60);
    return hours < 48 ? t("ago.hours", { count: hours }) : t("ago.days", { count: Math.round(hours / 24) });
  };

  // ---- account ---------------------------------------------------------------------------------------
  async function account(body) {
    const me = await api("api/me");
    body.append(make("h3", "", `${me.user.name} · ${roleName(me.user.role)}`));
    if (!me.secure && !me.local) {
      body.append(make("p", "warn-note", t("account.plainHttp")));
    }
    const form = make("form", "settings-form");
    const current = textInput("password", "current", "", "current-password");
    const next = textInput("password", "next", t("common.passwordLength"), "new-password");
    const again = textInput("password", "again", "", "new-password");
    const save = make("button", "small-button is-primary", t("account.changePassword"));
    form.append(make("h4", "", t("account.password")), field(t("account.current"), current), field(t("account.new"), next),
      field(t("account.newAgain"), again), save);
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (next.value !== again.value) { toast(t("account.passwordsDiffer")); return; }
      try { await api("api/password", { current: current.value, next: next.value }); location.href = "login"; } catch (error) { toast(error.message); }
    };
    body.append(form);

    body.append(make("h4", "", t("account.theme")));
    const theme = make("select");
    for (const [value, label] of [["system", t("account.theme.system")], ["light", t("account.theme.light")], ["dark", t("account.theme.dark")]]) {
      const option = make("option", "", label);
      option.value = value;
      theme.append(option);
    }
    theme.value = window.prefs?.get("theme") || "system";
    theme.onchange = () => window.prefs?.set("theme", theme.value);
    body.append(theme);

    // the account's own language, or DeepSeek Harness's (the browser's, when DSH says none); the hub keeps it
    body.append(make("h4", "", t("account.language")));
    const languages = window.hubLanguage?.() || { own: null, dsh: null, browser: i18n.browser() };
    const language = make("select");
    const followed = languages.dsh || languages.browser || i18n.browser();
    for (const [value, label] of [["", t("account.language.follow", { language: t(`language.${followed}`) })],
      ["en", "English"], ["zh", "中文"]]) {
      const option = make("option", "", label);
      option.value = value;
      language.append(option);
    }
    language.value = languages.own || "";
    language.onchange = () => window.hubSend?.({ type: "language", own: language.value || null });
    body.append(language);

    body.append(make("h4", "", t("account.signedIn")));
    const list = make("ul", "logins");
    for (const login of me.logins) {
      const item = make("li", login.current ? "is-current" : "");
      item.append(make("span", "", `${login.current ? t("account.thisBrowser") : login.agent.split(/[()]/)[1] || login.agent || t("account.aBrowser")}`),
        make("span", "muted", ` · ${login.address} · ${ago(login.seen)}`));
      list.append(item);
    }
    body.append(list, make("p", "muted", t("account.signsOutEverywhere")));
    body.append(button(t("account.signOut"), "danger", async () => { await api("api/logout", {}); location.href = "login"; }));
  }

  // ---- computers -------------------------------------------------------------------------------------
  const hubAddress = () => new URL(".", location.href).href.replace(/\/$/, "");
  function computers(body, options = {}) {
    if (state().user.role !== "owner") { body.append(make("p", "", t("computers.ownerOnly"))); return; }
    body.append(make("p", "muted", t("computers.about")));
    const add = make("form", "settings-form add-computer");
    const name = textInput("text", "name", t("computers.namePlaceholder"), "off");
    add.append(make("h4", "", t("computers.add")), field(t("computers.itsName"), name),
      make("button", "small-button is-primary", t("computers.getCode")));
    add.onsubmit = async (event) => {
      event.preventDefault();
      try { pairing = await api("api/nodes/pair", { name: name.value }); render(); } catch (error) { toast(error.message); }
    };
    body.append(add);
    if (pairing && pairing.expires > Date.now() / 1000) {
      const box = make("div", "pairing");
      box.append(make("div", "pairing-code", pairing.code),
        make("p", "", t("computers.pairingFor", { name: pairing.name })));
      const cli = make("pre");
      cli.append(make("code", "", `${t("computers.cliComment")}\nnode bin/dsh-hub.js join ${hubAddress()} ${pairing.code}\nnode bin/dsh-hub.js node`));
      const dsh = make("pre");
      dsh.append(make("code", "", `${t("computers.dshComment")}\n- id: dsh-hub\n  config:\n    role: node\n    hub: ${hubAddress()}\n    code: ${pairing.code}`));
      box.append(cli, dsh);
      body.append(box);
    }
    if (options.add) setTimeout(() => name.focus(), 0);

    const nodes = state().nodes || [];
    body.append(make("h4", "", nodes.length ? t("computers.yours") : t("computers.noneJoined")));
    for (const node of nodes) {
      const info = node.info || {};
      const card = make("div", `node-card${node.online ? " is-online" : ""}`);
      const head = make("div", "node-head");
      head.append(make("span", "computer-dot"), make("strong", "", node.name),
        make("span", "muted", node.online ? t("common.online") : t("computers.seen", { when: node.seen ? ago(node.seen) : t("computers.never") })));
      card.append(head);
      const facts = [
        [info.os || info.platform, info.arch].filter(Boolean).join(" "), info.hostname && t("computers.host", { name: info.hostname }),
        info.cpu && t("computers.cpu", { cpu: info.cpu, cores: info.cores }), info.memoryGB && t("computers.memory", { gb: info.memoryGB }),
        ...(info.gpus || []).map((gpu) => `GPU ${gpu.name}${gpu.memoryMB ? ` (${Math.round(gpu.memoryMB / 1024)} GB)` : ""}`),
        Object.keys(info.tools || {}).length && t("computers.has", { tools: Object.keys(info.tools).join(", ") }),
      ].filter(Boolean);
      const list = make("ul", "node-facts");
      for (const fact of facts) list.append(make("li", "", fact));
      card.append(list);
      card.append(nodeBots(node, info));
      const policy = make("select");
      for (const value of ["ask", "always", "never"]) {
        const option = make("option", "", t(`computers.policy.${value}`));
        option.value = value;
        policy.append(option);
      }
      policy.value = node.policy;
      policy.onchange = async () => {
        if (policy.value === "always" && !confirm(t("computers.alwaysConfirm", { name: node.name }))) { policy.value = node.policy; return; }
        try { await api("api/nodes/update", { id: node.id, policy: policy.value }); } catch (error) { toast(error.message); }
      };
      const actions = make("div", "node-actions");
      actions.append(policy,
        button(t("common.rename"), "", async () => {
          const value = prompt(t("computers.renamePrompt"), node.name);
          if (value && value.trim() !== node.name) try { await api("api/nodes/update", { id: node.id, name: value.trim() }); } catch (error) { toast(error.message); }
        }),
        button(t("common.remove"), "danger", async () => {
          if (!confirm(t("computers.removeConfirm", { name: node.name }))) return;
          try { await api("api/nodes/remove", { id: node.id }); } catch (error) { toast(error.message); }
        }));
      card.append(actions);
      body.append(card);
    }
  }

  /** The bots living on one computer, and adding one there (it runs in that computer's DSH, with its own account). */
  function nodeBots(node, info) {
    const box = make("div", "node-bots-box");
    box.append(make("h4", "", t("computers.botsHere")));
    if (!info.agents) {
      box.append(make("p", "muted", node.online ? t("computers.noDsh") : t("computers.offlineBots")));
      return box;
    }
    const mine = (state().bots || []).filter((bot) => bot.name.startsWith(`@${node.id}/`));
    const list = make("ul", "node-bots");
    for (const bot of mine) {
      const item = make("li");
      item.append(make("strong", "", bot.display), make("span", "muted", bot.description.replace(/\s*\(lives on .*\)$/, "")));
      list.append(item);
    }
    if (!mine.length) list.append(make("li", "muted", t("common.noneYet")));
    box.append(list);
    if (node.online) {
      box.append(button(t("computers.addBot", { name: node.name }), "", () => window.hubSettings.open("bots", { bot: { new: true, home: node.id } })));
    }
    return box;
  }

  // ---- bots ------------------------------------------------------------------------------------------
  // Every bot in one place: the hub's (made here, or from the config: locked), and those living on the computers.
  // `editing`: null (the list), { new: true, home? } or { name } (that bot's form).
  let editing = null;
  // (without a picture of its own: its model's character from the roster, when there is one)
  const face = (bot) => window.hubAvatar ? window.hubAvatar(bot.display, undefined, bot.picture, bot.picture ? null : bot.face || null)
    : make("span", "", bot.display.charAt(0));
  const modelLabel = (settings, model) => {
    if (!model) return t("model.dshDefault");
    const found = settings.models.find((item) => item.provider === model.provider && item.model === model.model);
    return found ? `${found.name} (${found.providerName})` : t("model.notOffered", { model: model.model, provider: model.provider });
  };

  async function bots(body) {
    if (state().user.role !== "owner") { body.append(make("p", "", t("bots.ownerOnly"))); return; }
    const settings = await api("api/bots");
    if (editing) return botForm(body, settings);
    body.append(make("p", "muted", t("bots.about")));
    const list = make("div", "bot-list");
    const row = (bot, tags, line, actions) => {
      const item = make("div", "bot-item");
      const text = make("div", "bot-text");
      const title = make("div", "bot-name", bot.display);
      for (const [label, kind] of tags) title.append(make("span", `bot-tag${kind ? ` is-${kind}` : ""}`, label));
      text.append(title, make("div", "bot-line muted", line));
      item.append(face(bot), text, ...actions);
      list.append(item);
    };
    for (const bot of settings.bots) {
      const tags = [[t("bots.onHub"), ""]];
      if (bot.locked) tags.push([t("bots.fromConfig"), "locked"]);
      if (bot.shared === "owner") tags.push([t("bots.onlyYou"), "private"]);
      row(bot, tags, [bot.description, modelLabel(settings, bot.model), bot.computers === false ? t("bots.noComputers") : ""].filter(Boolean).join(" · "),
        [button(bot.locked ? t("bots.picture") : t("common.edit"), "", () => { editing = { name: bot.name }; render(); })]);
    }
    for (const bot of settings.living) {
      row(bot, [[t("bots.livesOn", { name: bot.nodeName }), ""], ...(bot.online ? [] : [[t("common.offline"), "locked"]])],
        [bot.description.replace(/\s*\(lives on .*\)$/, ""), t("bots.ownDsh", { name: bot.nodeName })].filter(Boolean).join(" · "),
        [button(t("common.edit"), "", () => { editing = { name: bot.name }; render(); })]);
    }
    if (!settings.bots.length && !settings.living.length) list.append(make("p", "muted", t("bots.none")));
    body.append(list, button(t("bots.new"), "primary", () => { editing = { new: true }; render(); }));
  }

  // ---- the model a bot thinks with: cards, as dsh-llm-roster shows them ------------------------------------
  // One card per model however many ways DSH reaches it (a subscription's plugin, an API key, the DeepSeek account),
  // matched by name as the roster does: no vendor, lowercase, words joined by dashes. With the roster installed, each
  // card has its model's character (her face and name); without it, the model's initial.
  const slugOf = (id) => String(id).toLowerCase().split("/").pop().replace(/[^a-z0-9]+/g, "-");
  const WAYS = ["account", "key", "plugin"];
  const wayName = (way) => `${way.providerName} · ${t(`model.way.${WAYS.includes(way.kind) ? way.kind : "plugin"}`)}`;
  /** A name as the roster's art pack gives it ({ name, names: { "zh-cn": … } }), in the page's language. */
  const lookName = (look) => {
    if (!look) return "";
    const lang = String(window.hubI18n?.locale || document.documentElement.lang || navigator.language || "en").toLowerCase();
    const names = look.names || {};
    return names[lang] || names[lang.split("-")[0]] ||
      Object.entries(names).find(([key]) => key.split("-")[0] === lang.split("-")[0])?.[1] || look.name || "";
  };
  function mergeWays(models) {
    const cards = [];
    const byModel = new Map();
    for (const item of models) {
      const slug = slugOf(item.model);
      const found = byModel.get(slug);
      if (found && !found.ways.some((way) => way.provider === item.provider)) { found.ways.push(item); continue; }
      const card = { slug, ways: [item] };
      if (!found) byModel.set(slug, card);
      cards.push(card);
    }
    for (const card of cards) card.ways.sort((one, other) => (one.kind === "key") - (other.kind === "key")); // no key first
    return cards;
  }
  function cardFace(look, label) {
    const holder = make("span", `model-face${look?.rarity ? ` is-${look.rarity}` : ""}`);
    if (look?.face) {
      const image = make("img");
      image.alt = "";
      image.loading = "lazy";
      image.src = look.face;
      holder.append(image);
    } else holder.textContent = String(label || "?").trim().charAt(0).toUpperCase() || "?";
    return holder;
  }
  /** The cards; picking one sets draft.model ({ provider, model }, or null for DSH's default). */
  function modelCards(settings, draft, locked, changed = () => {}) {
    const box = make("div", "model-picker");
    const cards = mergeWays(settings.models);
    const same = (way, model) => model && way.provider === model.provider && way.model === model.model;
    const search = textInput("search", "model-search", t("model.search"), "off");
    const grid = make("div", "model-grid");
    const through = make("div", "model-ways");
    if (!settings.roster) box.append(make("p", "muted model-note", t("model.rosterNote")));
    const pick = (model) => {
      if (locked) return;
      draft.model = model;
      draw();
      changed();
    };
    function tile(look, title, line, ways, chosen, onClick) {
      const card = make("button", `model-card${chosen ? " is-on" : ""}`);
      card.type = "button";
      card.disabled = locked;
      card.setAttribute("aria-pressed", String(chosen));
      card.title = [lookName(look), title, ways].filter(Boolean).join(" · ");
      const text = make("span", "model-text");
      if (look) text.append(make("span", "model-character", lookName(look)));
      text.append(make("span", "model-name", title), make("span", "model-way", line));
      card.append(cardFace(look, title), text);
      card.onclick = onClick;
      return card;
    }
    function draw() {
      const query = search.value.trim().toLowerCase();
      grid.replaceChildren();
      const fallback = settings.defaultModel;
      if (!query) {
        grid.append(tile(fallback?.look, t("model.default"), fallback ? fallback.model : t("model.whateverDsh"), "", !draft.model,
          () => pick(null)));
      }
      let current = null;
      for (const card of cards) {
        const chosenWay = card.ways.find((way) => same(way, draft.model));
        if (chosenWay) current = card;
        const way = chosenWay || card.ways[0];
        const look = way.look || card.ways.find((item) => item.look)?.look || null;
        const words = [way.name, lookName(look), ...card.ways.map((item) => item.providerName)].join(" ").toLowerCase();
        if (query && !words.includes(query)) continue;
        const line = card.ways.length > 1 ? t("model.ways", { count: card.ways.length }) : wayName(way);
        grid.append(tile(look, way.name, line, card.ways.map(wayName).join(", "), Boolean(chosenWay), () => pick({ provider: way.provider, model: way.model })));
      }
      if (draft.model && !current) {
        grid.append(tile(null, draft.model.model, t("model.notOfferedNow", { provider: draft.model.provider }), "", true, () => {}));
      }
      // the chosen model's ways: which one it goes through
      through.replaceChildren();
      if (current && current.ways.length > 1) {
        through.append(make("span", "model-ways-label", t("model.through")));
        for (const way of current.ways) {
          const chip = make("button", `preset${same(way, draft.model) ? " is-on" : ""}`, wayName(way));
          chip.type = "button";
          chip.disabled = locked;
          chip.onclick = () => pick({ provider: way.provider, model: way.model });
          through.append(chip);
        }
      }
    }
    search.oninput = draw;
    draw();
    box.append(search, grid, through);
    return box;
  }

  function botForm(body, settings) {
    const current = editing.new ? null
      : settings.bots.find((bot) => bot.name === editing.name) || settings.living.find((bot) => bot.name === editing.name);
    if (!editing.new && !current) { editing = null; return bots(body); }
    const living = current ? current.name.startsWith("@") : Boolean(editing.home);
    const locked = Boolean(current?.locked);
    const draft = {
      display: current?.display || "", description: (current?.description || "").replace(/\s*\(lives on .*\)$/, ""),
      prompt: current?.prompt || "", preset: current?.preset || "", picture: current?.picture || null,
      model: current?.model || null, computers: current ? current.computers !== false : true,
      shared: current?.shared || "everyone", home: editing.home || "",
    };
    body.append(make("h3", "", current ? (locked ? t("botForm.fromConfig", { name: current.display }) : t("botForm.edit", { name: current.display }))
      : t("botForm.new")));
    if (locked) body.append(make("p", "muted", t("botForm.lockedNote")));
    if (current && living && current.prompt === undefined) {
      body.append(make("p", "muted", t("botForm.livingNote", { name: current.nodeName })));
    }
    const form = make("div", "new-bot");

    // the picture: shown, uploaded, taken away
    const side = make("div", "bot-face");
    const preview = make("div", "bot-face-big");
    // without a picture: the face of the model it thinks with (as the chat will show it)
    const modelLook = () => {
      if (living) return null;
      const way = draft.model ? settings.models.find((item) => item.provider === draft.model.provider && item.model === draft.model.model)
        : settings.defaultModel;
      return way?.look || null;
    };
    const showFace = () => preview.replaceChildren(face({ display: draft.display || "?", picture: draft.picture, face: modelLook()?.face }));
    showFace();
    const file = make("input");
    Object.assign(file, { type: "file", accept: "image/png,image/jpeg,image/gif,image/webp,image/avif", hidden: true });
    file.onchange = async () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      try {
        const response = await fetch("api/bots/picture", { method: "POST",
          headers: i18n.headers({ "Content-Type": chosen.type || "application/octet-stream" }), body: chosen });
        const answer = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(answer.error || t("error.refused", { status: response.status }));
        draft.picture = answer.file.id;
        showFace();
      } catch (error) { toast(error.message); }
      file.value = "";
    };
    side.append(preview, file, button(t("botForm.upload"), "", () => file.click()),
      button(t("botForm.noPicture"), "", () => { draft.picture = null; showFace(); }));
    form.append(side);

    const fields = make("div", "bot-fields");
    const name = textInput("text", "display", t("botForm.namePlaceholder"), "off");
    name.value = draft.display;
    name.disabled = locked;
    name.oninput = () => { draft.display = name.value; showFace(); };
    fields.append(field(t("common.name"), name));

    if (!current) {
      // where it lives: the hub, or a computer running DSH (it thinks with that computer's own sign-in)
      const home = make("select");
      home.append(Object.assign(make("option", "", t("botForm.theHub")), { value: "" }));
      for (const computer of settings.computers) {
        const option = make("option", "", computer.online ? computer.name : t("botForm.offline", { name: computer.name }));
        option.value = computer.id;
        option.disabled = !computer.online;
        home.append(option);
      }
      home.value = draft.home;
      home.onchange = () => { editing = { new: true, home: home.value }; draft.home = home.value; render(); };
      fields.append(field(t("botForm.livesOn"), home));
    }

    const about = textInput("text", "description", t("botForm.aboutPlaceholder"), "off");
    about.value = draft.description;
    about.disabled = locked;
    fields.append(field(t("botForm.about"), about));

    // a preset fills the personality in; it is the bot's own from then on
    const prompt = make("textarea", "bot-prompt");
    Object.assign(prompt, { rows: 6, placeholder: t("botForm.personalityPlaceholder"), value: draft.prompt });
    prompt.disabled = locked;
    if (!locked) {
      const presets = make("div", "presets");
      for (const preset of settings.presets) {
        const chip = make("button", `preset${draft.preset === preset.id ? " is-on" : ""}`, preset.label);
        chip.type = "button";
        chip.title = preset.about;
        chip.onclick = () => {
          // (the personality is written in English, the language bots are told who they are in)
          const filled = preset.prompt.replaceAll("{name}", name.value.trim() || "the assistant");
          if (prompt.value.trim() && prompt.value !== filled && !confirm(t("botForm.replaceConfirm", { preset: preset.label }))) return;
          prompt.value = filled;
          draft.preset = preset.id;
          for (const other of presets.children) other.classList.toggle("is-on", other === chip);
        };
        presets.append(chip);
      }
      fields.append(make("h4", "", t("botForm.startFrom")), presets);
    }
    fields.append(make("h4", "", t("botForm.personality")), prompt);

    const checks = [];
    if (!living) {
      fields.append(make("h4", "", t("botForm.thinksWith")), modelCards(settings, draft, locked, showFace));

      const tick = (label, on, set) => {
        const box = make("input");
        Object.assign(box, { type: "checkbox", checked: on, disabled: locked });
        const line = make("label", "check");
        line.append(box, make("span", "", label));
        fields.append(line);
        checks.push(() => set(box.checked));
      };
      tick(t("botForm.mayUseComputers"), draft.computers, (value) => { draft.computers = value; });
      tick(t("botForm.everyone"), draft.shared !== "owner", (value) => { draft.shared = value ? "everyone" : "owner"; });
    } else {
      fields.append(make("p", "muted", t("botForm.livingModel")));
    }

    const actions = make("div", "bot-actions");
    const save = button(current ? t("common.save") : t("botForm.create"), "primary", async () => {
      for (const take of checks) take();
      const payload = locked ? { picture: draft.picture }
        : { display: name.value.trim(), description: about.value.trim(), prompt: prompt.value.trim(), preset: draft.preset, picture: draft.picture,
            ...(living ? {} : { model: draft.model, computers: draft.computers, shared: draft.shared }) };
      if (living && current && !payload.prompt) delete payload.prompt;
      try {
        if (current) await api("api/bots/update", { name: current.name, ...payload });
        const made = current ? null : await api("api/bots", { ...payload, ...(draft.home ? { home: draft.home } : {}) });
        toast(current ? t("botForm.saved", { name: payload.display || current.display }) : t("botForm.made", { name: payload.display }));
        editing = null;
        // a new contact: its chat opens, once the page knows the bot
        if (made?.bot?.name) { dialog.hidden = true; window.hubContacts?.made(made.bot.name); return; }
        render();
      } catch (error) { toast(error.message); }
    });
    actions.append(save, button(t("common.cancel"), "", () => { editing = null; render(); }));
    if (current && !locked) {
      actions.append(button(t("common.remove"), "danger", async () => {
        if (!confirm(t("botForm.removeConfirm", { name: current.display }))) return;
        try { await api("api/bots/remove", { name: current.name }); editing = null; render(); } catch (error) { toast(error.message); }
      }));
    }
    fields.append(actions);
    form.append(fields);
    body.append(form);
    setTimeout(() => (locked ? null : name).focus?.(), 0);
  }

  // ---- people ----------------------------------------------------------------------------------------
  async function people(body) {
    const { users } = await api("api/users");
    body.append(make("p", "muted", t("people.about")));
    for (const user of users) {
      const row = make("div", "person");
      row.append(make("strong", "", user.name), make("span", "muted", ` · ${roleName(user.role)}`));
      if (user.role !== "owner") {
        row.append(button(t("common.remove"), "danger", async () => {
          if (!confirm(t("people.removeConfirm", { name: user.name }))) return;
          try { await api("api/users/remove", { id: user.id }); render(); } catch (error) { toast(error.message); }
        }));
      }
      body.append(row);
    }
    const form = make("form", "settings-form");
    const name = textInput("text", "name", "", "off");
    const password = textInput("password", "password", t("common.passwordLength"), "new-password");
    form.append(make("h4", "", t("people.add")), field(t("common.name"), name), field(t("common.password"), password),
      make("button", "small-button is-primary", t("people.addButton")));
    form.onsubmit = async (event) => {
      event.preventDefault();
      try { await api("api/users", { name: name.value, password: password.value }); toast(t("people.added", { name: name.value })); render(); } catch (error) { toast(error.message); }
    };
    body.append(form);
  }

  // ---- the dialog ------------------------------------------------------------------------------------
  const TABS = { bots: bots, account: account, computers: computers, people: people };
  function renderTabs() {
    const owner = state()?.user.role === "owner";
    const tabs = $("#settings-tabs");
    tabs.replaceChildren();
    for (const key of Object.keys(TABS)) {
      if (!owner && key !== "account") continue;
      const node = make("button", `tab${key === tab ? " is-current" : ""}`, t(`settings.tab.${key}`));
      node.type = "button";
      node.setAttribute("role", "tab");
      node.onclick = () => { tab = key; editing = null; render(); };
      tabs.append(node);
    }
  }
  async function render(options = {}) {
    renderTabs();
    const body = $("#settings-body");
    const fresh = make("div");
    try { await TABS[tab](fresh, options); } catch (error) { if (error.message !== "signed out") fresh.append(make("p", "warn-note", error.message)); }
    body.replaceChildren(fresh);
  }
  /** The language changed (or which one the account follows): drawn again, except a bot's form being filled in. */
  function retext() {
    if (dialog.hidden) return;
    if (tab === "bots" && editing) renderTabs();
    else render();
  }
  const dialog = $("#settings");
  window.hubSettings = {
    open (which = "account", options = {}) { tab = which; editing = options.bot ?? null; dialog.hidden = false; render(options); },
    // the bots' list follows changes made elsewhere; a form being filled in is left alone
    refresh () { if (!dialog.hidden && (tab === "computers" || (tab === "bots" && !editing))) render(); },
    retext,
  };
  i18n.onChange(retext);
  $("#settings-close").onclick = () => { dialog.hidden = true; };
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.hidden = true; });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") dialog.hidden = true; });
})();
