/*
 * The AI-usage page: fetches aiusage's `report --json` and renders it.
 *
 * Semantics are ported from aiusage's own figure and former page
 * (src/chart/tokens.ts, figure.ts, page.ts, estimate.ts): vendor colours and
 * marks, display names, number formats, provenance labels, the paid-under-plan
 * arithmetic and the decayed daily estimate. Absent stays absent: a null or
 * `unavailable` figure is drawn as "—", never as 0.
 */
(() => {
  'use strict';

  const DEFAULT_DATA = 'https://cdn.maurice-frank.com/morris-media/usage/report.json';
  /** Desktop is a one-screen dashboard (usage.css repeats this query): the table shows the rows that fit. */
  const DASHBOARD = matchMedia('(min-width: 1100px) and (min-height: 640px)');
  const $ = (id) => document.getElementById(id);

  // ---- Visual vocabulary (aiusage src/chart/tokens.ts) ---------------------

  /** Ordered token classes take the monochrome ramp (CSS vars, so dark mode flips it). */
  const TOKEN_CLASSES = [
    { key: 'inputTokens', label: 'input', colour: 'var(--tc-0)' },
    { key: 'outputTokens', label: 'output', colour: 'var(--tc-1)' },
    { key: 'cacheCreationTokens', label: 'cache write', colour: 'var(--tc-2)' },
    { key: 'cacheReadTokens', label: 'cache read', colour: 'var(--tc-3)' },
  ];

  const SERIES_COLOURS = ['#19C37D', '#3186FF', '#AB68FF', '#F9C322', '#2E9C8F', '#9C6B3C'];

  /* Brand colours as the vendors publish them, legibility or not. Where two would share one:
     - Anthropic: Claude Code (and Claude models) take the brand clay #D97757; the Anthropic platform (API)
       a fixed deviation, the clay darkened to #B45A3C.
     - OpenAI's brand is black, as is pi's. OpenAI keeps it: Codex is drawn in ink (black on paper, white in
       dark mode); the OpenAI platform (API) and GPT models a fixed deviation, 55% grey #737373. pi, whose
       black is only a default, steps aside to a light grey #B8B8B8.
     - OpenRouter's brand flips with the theme: #7624F4 on paper, #C8FF01 in dark mode (usage.css). */
  function vendorColour(vendor) {
    switch (vendor) {
      case 'claude': case 'claudecode': return '#D97757';
      case 'anthropic': return '#B45A3C';
      case 'codex': return 'var(--text-primary)';
      case 'openai': return '#737373';
      case 'gemini': case 'googlecloud': return '#3186FF';
      case 'antigravity': return '#A142F4';
      case 'openrouter': return 'var(--brand-openrouter)';
      case 'pi': case 'zai': return '#B8B8B8';
      case 'local': return 'var(--text-secondary)';
      default: return '#D4D4CF';
    }
  }

  /** A name gets a vendor's mark only when it identifies that vendor unambiguously. */
  function vendorOf(name) {
    const key = String(name).toLowerCase();
    if (/^(pi|pi[-\s]agent)$/.test(key)) return 'pi';
    if (/^claude$|claude[-\s]code/.test(key)) return 'claudecode';
    if (/(^|[/\s[])claude/.test(key)) return 'claude';
    if (/(^|[/\s[])anthropic/.test(key)) return 'anthropic';
    if (/(^|[/\s[])codex/.test(key)) return 'codex';
    if (/(^|[/\s[])(openai|chatgpt|gpt-|o[134]-)/.test(key)) return 'openai';
    if (/(^|[/\s[])antigravity/.test(key)) return 'antigravity';
    if (/(^|[/\s[])(vertex|gcp|google[-\s]cloud)/.test(key)) return 'googlecloud';
    if (/(^|[/\s[])gemini/.test(key)) return 'gemini';
    if (/(^|[/\s[])(z-ai|zai|zhipu|glm)/.test(key)) return 'zai';
    if (/openrouter|router/.test(key)) return 'openrouter';
    if (/ccusage|local/.test(key)) return 'local';
    return 'other';
  }

  /** The company behind a vendor, where it runs more than one: its agent and its platform share a group in the table's treemaps. */
  const VENDOR_GROUPS = { claude: 'Anthropic', claudecode: 'Anthropic', anthropic: 'Anthropic', codex: 'OpenAI', openai: 'OpenAI', gemini: 'Google', googlecloud: 'Google', antigravity: 'Google' };
  const groupOf = (vendor, label) => VENDOR_GROUPS[vendor] ?? label;

  const paint = (colour) => `fill:${colour}`;

  const CANONICAL_NAMES = {
    anthropic: 'Anthropic', openrouter: 'OpenRouter', openai: 'OpenAI', gemini: 'Gemini',
    claude: 'Claude Code', codex: 'Codex', chatgpt: 'ChatGPT', opencode: 'OpenCode', amp: 'Amp', copilot: 'Copilot',
    cursor: 'Cursor', vertex: 'Vertex AI', bedrock: 'Bedrock', pi: 'pi', antigravity: 'Antigravity',
  };
  const canonicalName = (name) => CANONICAL_NAMES[String(name).toLowerCase()] ?? name;

  /* The vendors' own marks: LobeHub's MIT-licensed icon set (@lobehub/icons-static-svg
     1.95.1), as vendored in aiusage's brand/vendor-marks/. */
  const VENDOR_PATHS = {
    openai: ['M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z'],
    claude: ['M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z'],
    claudecode: ['M20.998 10.949H24v3.102h-3v3.028h-1.487V20H18v-2.921h-1.487V20H15v-2.921H9V20H7.488v-2.921H6V20H4.487v-2.921H3V14.05H0V10.95h3V5h17.998v5.949zM6 10.949h1.488V8.102H6v2.847zm10.51 0H18V8.102h-1.49v2.847z'],
    anthropic: ['M13.827 3.52h3.603L24 20h-3.603l-6.57-16.48zm-7.258 0h3.767L16.906 20h-3.674l-1.343-3.461H5.017l-1.344 3.46H0L6.57 3.522zm4.132 9.959L8.453 7.687 6.205 13.48H10.7z'],
    openrouter: ['M18.654 3.87a5.087 5.087 0 110 10.174L23.7 19.09c.64.641.187 1.737-.72 1.737H8.48a8.479 8.479 0 010-16.958h10.175zM8.479 7.26a5.087 5.087 0 100 10.176 5.087 5.087 0 000-10.175z'],
    antigravity: ['M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z'],
    gemini: ['M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z'],
    googlecloud: ['M4.914 5.18c3.32-3.762 9.095-4.247 12.91-1.13l.362.312.252.232A9.4 9.4 0 0121.02 8.93 6.778 6.778 0 0124 14.597c-.028 3.744-3.087 6.726-6.83 6.697H6.739a6.746 6.746 0 01-3.869-1.222l-.224-.162-.302-.247a6.778 6.778 0 01.54-10.673l-.004.001a9.644 9.644 0 012.034-3.812zm10.345 2.11c-2.143-1.734-5.282-1.46-7.138.578l-.026.025a6.77 6.77 0 014.045 2.523l-3.023 3.023a2.606 2.606 0 10-2.379 3.682h10.43c1.44 0 2.607-1.137 2.607-2.576a2.607 2.607 0 00-2.606-2.607v-.52a5.205 5.205 0 00-1.685-3.933l-.225-.195z'],
    pi: ['M1 1h16.5v11H12v5.5H6.5V23H1V1zm5.5 5.5V12H12V6.5H6.5z', 'M17.5 12H23v11h-5.5V12z'],
    zai: ['M12.105 2L9.927 4.953H.653L2.83 2h9.276zM23.254 19.048L21.078 22h-9.242l2.174-2.952h9.244zM24 2L9.264 22H0L14.736 2H24z'],
  };

  /** A vendor mark as inline SVG; local usage a terminal prompt, an unknown name a neutral ring. */
  function mark(vendor, colour = vendorColour(vendor)) {
    const fill = colour;
    const stroke = `fill="none" stroke="${fill}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
    let inner;
    if (vendor === 'local') inner = `<rect x="1.5" y="3" width="21" height="18" rx="3" ${stroke}/><path d="M7 9l4 3-4 3" ${stroke}/>`;
    else if (vendor === 'other' || !(VENDOR_PATHS[vendor] || vendor === 'codex')) inner = `<circle cx="12" cy="12" r="9" ${stroke}/>`;
    else inner = `<g style="fill:${fill}" fill-rule="evenodd">${(VENDOR_PATHS[vendor] ?? VENDOR_PATHS.openai).map((d) => `<path d="${d}"/>`).join('')}</g>`;
    return `<svg class="mark" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  }

  const MODEL_FAMILIES = { deepseek: 'DeepSeek', glm: 'GLM', gpt: 'GPT', minimax: 'MiniMax' };
  const capitalise = (word) => word.charAt(0).toUpperCase() + word.slice(1);

  /** `claude-opus-4-8` → `Opus 4.8`; display only, the full id stays on hover. */
  function displayModel(id) {
    const tag = /^\[[^\]]+\]\s*/.exec(id)?.[0] ?? '';
    const name = id.slice(tag.length).replace(/^.*\//, '').replace(/-(\d{8}|\d{4}-\d{2}-\d{2}|\d{4})$/, '');
    const modern = /^claude-([a-z]+)-(\d+)(?:[-.](\d+))?$/.exec(name);
    const legacy = /^claude-(\d+)(?:[-.](\d+))?-([a-z]+)$/.exec(name);
    const [family, major, minor] = modern ? [modern[1], modern[2], modern[3]] : legacy ? [legacy[3], legacy[1], legacy[2]] : [];
    if (family && major) return `${tag}${capitalise(family)} ${major}${minor ? `.${minor}` : ''}`;
    const [first = '', ...rest] = name.split('-');
    return name ? `${tag}${[MODEL_FAMILIES[first] ?? capitalise(first), ...rest].join(' ')}` : id;
  }

  // ---- Formats ---------------------------------------------------------------

  const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ABSENT = '<span class="absent" title="not reported">—</span>';

  /** Whole dollars; a non-zero amount under 50¢ reads "< $1", not a measured-looking "$0". */
  const wholeUsd = (value) => (value > 0 && value < 0.5 ? '< $1' : `$${Math.round(value).toLocaleString('en-US')}`);

  function compactTokens(value) {
    for (const [scale, suffix] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']]) {
      if (value >= scale) return `${(value / scale).toFixed(value / scale >= 10 ? 0 : 1)}${suffix}`;
    }
    return String(Math.round(value));
  }

  function tableTokens(value) {
    if (value < 1000) return String(Math.round(value));
    const thousands = Math.round(value / 1e3);
    if (thousands < 1000) return `${thousands}K`;
    if (value < 1e9) return `${Math.round(value / 1e6).toLocaleString('en-US')}M`;
    return `${(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  }

  const compactValue = (unit, value) => (unit === 'usd'
    ? value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value));

  const shortDate = (day) => (day ? new Date(`${day}T00:00:00Z`).toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—');
  const percent = (share) => `${(share * 100).toFixed(0)}%`;

  // ---- Dates -----------------------------------------------------------------

  function addDays(day, n) {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + n);
    return date.toISOString().slice(0, 10);
  }
  const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
  const dayKey = (iso, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

  // ---- Report shape ----------------------------------------------------------

  const periodsOf = (report) => report.daily ?? report.weekly ?? report.monthly ?? [];
  const periodNoun = (report, plural) => `${report.weekly ? 'Week' : report.monthly ? 'Month' : 'Day'}${plural ? 's' : ''}`;
  const cadenceOf = (report) => (report.weekly ? 'Weekly' : report.monthly ? 'Monthly' : 'Daily');
  /** A cost the platform could not give is absent, not zero. */
  const costOf = (row) => (row.totalCost == null || row.metadata?.costSource === 'unavailable' ? null : row.totalCost);

  /** Series come from the first non-model split, as aiusage's own figure picks them. */
  const DIMENSIONS = [
    ['agent', 'agentBreakdowns'], ['provider', 'providerBreakdowns'], ['API key', 'apiKeyBreakdowns'],
    ['account', 'accountBreakdowns'], ['workspace', 'workspaceBreakdowns'],
  ];

  function seriesDimension(rows) {
    for (const [noun, key] of DIMENSIONS) {
      if (rows.some((row) => Array.isArray(row[key]))) {
        return { noun, partsOf: (row) => (row[key] ?? []).map((b) => ({ id: b.id ?? b.name, name: b.name || (b.id ?? ''), cost: b.cost ?? 0, tokens: b.totalTokens, models: b.models ?? [] })) };
      }
    }
    return {
      noun: 'model',
      partsOf: (row) => row.modelBreakdowns.map((m) => ({ id: m.modelName, name: m.modelName, cost: m.cost ?? 0, tokens: m.inputTokens + m.outputTokens + m.cacheCreationTokens + m.cacheReadTokens, models: [m.modelName] })),
    };
  }

  function markFor(name, models) {
    const own = vendorOf(name);
    if (own !== 'other') return own;
    const vendors = new Set([...models].map(vendorOf));
    vendors.delete('other');
    return vendors.size === 1 ? [...vendors][0] : 'other';
  }

  /** Port of figure.ts buildSeries: largest first, a vendor's later series take a spare palette slot. */
  function buildSeries(rows, partsOf, byCost) {
    const found = new Map();
    rows.forEach((row, index) => {
      for (const part of partsOf(row)) {
        const entry = found.get(part.id) ?? { label: part.name || part.id, cost: rows.map(() => 0), tokens: rows.map(() => 0), models: new Set() };
        entry.cost[index] += part.cost;
        entry.tokens[index] += part.tokens;
        for (const model of part.models) entry.models.add(model);
        found.set(part.id, entry);
      }
    });
    const sum = (values) => values.reduce((total, one) => total + one, 0);
    return [...found.entries()]
      .map(([key, entry]) => {
        const vendor = markFor(key, entry.models);
        let label = entry.label;
        if (label.includes('/') && vendor !== 'other') {
          const parts = label.split('/');
          if (vendorOf(parts[0]) !== 'other') label = parts.slice(1).join('/');
        }
        return { key, label: canonicalName(label), vendor, cost: entry.cost, tokens: entry.tokens, costTotal: sum(entry.cost), tokenTotal: sum(entry.tokens) };
      })
      .sort((a, b) => (byCost ? b.costTotal - a.costTotal || b.tokenTotal - a.tokenTotal : b.tokenTotal - a.tokenTotal) || a.key.localeCompare(b.key))
      .map((entry, index, array) => {
        const sameVendor = array.slice(0, index).filter((e) => vendorColour(e.vendor) === vendorColour(entry.vendor)).length;
        let colour = vendorColour(entry.vendor);
        if (sameVendor > 0) {
          const worn = new Set(array.slice(0, index).map((e) => e.colour));
          const offset = [...SERIES_COLOURS.keys()].find((step) => !worn.has(SERIES_COLOURS[(index + step) % SERIES_COLOURS.length]));
          colour = SERIES_COLOURS[(index + (offset ?? 0)) % SERIES_COLOURS.length];
        }
        entry.colour = colour;
        return entry;
      });
  }

  /**
   * Out of pocket under the stated plans (meta.billing): a metered agent its API
   * cost (credits too: they were bought), a subscription its monthly fee spread over
   * `days`. An agent with no stated plan stays at API cost and is named. Null
   * without plans or without a per-agent split. UNRESOLVED (as in aiusage): a plan
   * is taken to hold across the whole window.
   */
  function paidOf(rows, days, billing) {
    const plans = Object.entries(billing ?? {});
    if (plans.length === 0) return null;
    if (rows.some((row) => row.totalTokens > 0 && !row.agentBreakdowns)) return null;
    let usd = 0;
    const atApiRates = new Set();
    for (const row of rows) {
      for (const agent of row.agentBreakdowns ?? []) {
        const id = agent.id ?? agent.name;
        const plan = billing[id];
        if (!plan) atApiRates.add(id);
        if (plan?.kind !== 'subscription') usd += agent.cost ?? 0;
      }
    }
    for (const [, plan] of plans) if (plan.kind === 'subscription') usd += ((plan.monthlyUsd * 12) / 365) * days;
    return { usd, atApiRates: [...atApiRates].sort() };
  }

  const feePerDay = (plan) => (plan.monthlyUsd * 12) / 365;

  /**
   * Each series' billed amount per period, paidOf's arithmetic split by series: metered
   * credits or unplanned at API cost, a subscription its daily fee on every
   * period with usage (so a day without any usage, absent from the rows, carries none,
   * and a plan no series used is not drawn). Assumes series are agents (paidOf's key)
   * and periods are days, as the table's Paid column does. Sets `s.billed`; false when
   * there is nothing to bill against.
   */
  function addBilled(report, rows, series) {
    const plans = report.meta.billing ?? {};
    if (!report.meta.costIncluded || paidOf(rows, 1, plans) === null) return false;
    for (const s of series) {
      const plan = plans[s.key];
      s.billed = s.cost.map((cost) => (plan?.kind === 'subscription' ? feePerDay(plan) : cost));
    }
    return true;
  }

  /*
   * The API value tab's series: who sends the bill. An agent bills through its company
   * (VENDOR_GROUPS: Claude Code and the Anthropic platform are Anthropic's, Codex and the
   * OpenAI platform OpenAI's, Gemini CLI and Antigravity Google's), or through the platform
   * the report's local-overlap-removed notice names (AIUSAGE_LOCAL_BILLED_VIA: pi through
   * OpenRouter). Models bought on OpenRouter stay OpenRouter's, Claude and GPT included.
   * Colours as vendorColour's decisions: Anthropic its clay, OpenAI ink, OpenRouter its own.
   */
  const BILLERS = { Anthropic: ['anthropic', '#D97757'], OpenAI: ['openai', 'var(--text-primary)'], OpenRouter: ['openrouter', 'var(--brand-openrouter)'], Google: ['gemini', '#3186FF'] };

  function billerSeries(report, series) {
    const ids = new Map(report.meta.providers.map((p) => [p.label, p.id]));
    const via = new Map();
    for (const n of report.meta.notices) {
      const m = n.code === 'local-overlap-removed' && /says (\S+) is billed through ([^,.]+)/.exec(n.message);
      if (m) via.set(m[1], canonicalName(ids.get(m[2]) ?? m[2]));
    }
    const groups = new Map();
    for (const s of series) {
      const name = via.get(s.key) ?? groupOf(s.vendor, s.label);
      const [vendor, colour] = BILLERS[name] ?? [s.vendor, s.colour];
      const g = groups.get(name) ?? { key: name, label: name, vendor, colour, cost: s.cost.map(() => 0), tokens: s.tokens.map(() => 0), costTotal: 0 };
      s.cost.forEach((v, i) => { g.cost[i] += v; g.tokens[i] += s.tokens[i]; g.costTotal += v; });
      groups.set(name, g);
    }
    return [...groups.values()].sort((a, b) => b.costTotal - a.costTotal);
  }

  // ---- Plans ---------------------------------------------------------------

  /** API cost against out of pocket, one row per agent and its stated plan: the Total box's detail. */
  function plansTable(rows, billing, days) {
    const agents = new Map();
    for (const row of rows) {
      for (const agent of row.agentBreakdowns ?? []) {
        const id = agent.id ?? agent.name;
        const entry = agents.get(id) ?? { api: 0, absent: false };
        if (agent.cost == null || agent.costSource === 'unavailable') entry.absent = true;
        entry.api += agent.cost ?? 0;
        agents.set(id, entry);
      }
    }
    for (const id of Object.keys(billing)) if (!agents.has(id)) agents.set(id, { api: 0, absent: false, unused: true });
    const lines = [...agents.entries()].map(([id, entry]) => {
      const plan = billing[id];
      const paid = plan?.kind !== 'subscription' ? entry.api : ((plan.monthlyUsd * 12) / 365) * days;
      const name = !plan ? 'no plan: API rates' : plan.kind === 'subscription' ? `$${plan.monthlyUsd}/mo` : plan.kind === 'credits' ? 'credits' : 'metered';
      return { id, entry, paid, name };
    }).sort((a, b) => b.entry.api - a.entry.api || a.id.localeCompare(b.id));
    const api = lines.reduce((sum, line) => sum + line.entry.api, 0);
    const paid = lines.reduce((sum, line) => sum + line.paid, 0);
    return `<table class="plans">
<caption>Per plan, whole window (${days} days)</caption>
<thead><tr><th>Agent</th><th>Plan</th><th class="r">API cost</th><th class="r">Paid</th></tr></thead>
<tbody>${lines.map(({ id, entry, paid: out, name }) => `<tr><td>${mark(vendorOf(id))} ${esc(canonicalName(id))}</td><td class="plan">${esc(name)}</td><td class="r num">${entry.unused ? ABSENT : wholeUsd(entry.api)}${entry.absent ? ' <span class="absent" title="some cost not reported">*</span>' : ''}</td><td class="r num">${wholeUsd(out)}</td></tr>`).join('')}</tbody>
<tfoot><tr><td>Total</td><td></td><td class="r num">${wholeUsd(api)}</td><td class="r num">${wholeUsd(paid)}</td></tr></tfoot>
</table>`;
  }

  // ---- Estimates (aiusage src/chart/estimate.ts) -----------------------------

  const WINDOW_DAYS = 30;
  const HALF_LIFE_DAYS = 7;
  const BAND_FLOOR = 3;
  const LINE_CLEARANCE = 0.8;
  // Sparkline zero, below the svg's bottom edge (y = 100) by more than half the stroke, so
  // a zero run is clipped away; 8 is the top.
  const SPARK_ZERO = 104;
  const sparkY = (value, top) => SPARK_ZERO - (value / (top || 1)) * (SPARK_ZERO - 8);

  /** The daily series up to the last complete day, or null with under a week of it. */
  function estimateModel(report) {
    if (!report.daily) return null;
    const { since, until } = report.meta.range;
    const today = dayKey(report.meta.generatedAt, report.meta.timezone);
    const lastComplete = today <= until ? addDays(today, -1) : until;
    const unit = report.meta.costIncluded ? 'usd' : 'tokens';
    const byDay = new Map(report.daily.map((row) => [row.period, unit === 'usd' ? (row.totalCost ?? 0) : row.totalTokens]));
    const days = [];
    for (let day = since; day <= lastComplete; day = addDays(day, 1)) days.push(day);
    if (days.length < 7) return null;
    // Days without a row count as zero, as aiusage's run-rate cards do.
    const values = days.map((day) => byDay.get(day) ?? 0);
    const max = Math.max(...values);
    if (max <= 0) return null;
    return { days, values, unit, xMax: max * 1.05 };
  }

  /**
   * The decayed estimate as of day `at`: each of the last 30 days discounted by
   * age (half-life 7); flat prior, so the posterior mean is the weighted mean and
   * its spread the weighted sd over √(Kish's effective n).
   */
  function estimateFrame(model, at) {
    const { values, xMax } = model;
    const fade = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
    const covers = values.map((_, day) => fade(at - day + 1) * fade(WINDOW_DAYS - (at - day)));
    const weights = covers.map((cover, day) => cover * 2 ** (-Math.max(at - day, 0) / HALF_LIFE_DAYS));
    const sum = (list, of) => list.reduce((total, w, day) => total + of(w, values[day] ?? 0), 0);
    const total = sum(weights, (w) => w);
    const mean = total > 0 ? sum(weights, (w, v) => w * v) / total : 0;
    const coverTotal = sum(covers, (c) => c);
    const flat = coverTotal > 0 ? sum(covers, (c, v) => c * v) / coverTotal : 0;
    const squares = sum(weights, (w) => w * w);
    const nEff = squares > 0 ? (total * total) / squares : 0;
    const spread = total > 0 ? sum(weights, (w, v) => w * (v - mean) ** 2) / total : 0;
    const sd = nEff > 1 ? Math.sqrt((spread * nEff) / (nEff - 1) / nEff) : xMax;
    return { mean, flat, sd, nEff };
  }

  function cumulativePath(cum, at) {
    const n = cum.length;
    const total = cum[n - 1] || 1;
    const x = (k) => ((k + 1) / n) * 1000;
    const points = [`0,${SPARK_ZERO}`];
    for (let k = 0; k <= at && k < n; k += 1) points.push(`${x(k).toFixed(2)},${sparkY(cum[k] ?? 0, total).toFixed(2)}`);
    return { line: `M${points.join('L')}`, value: at < 0 ? 0 : (cum[at] ?? 0) };
  }

  function levelPath(series, first, top, at) {
    const n = series.length;
    const x = (k) => (k / Math.max(n - 1, 1)) * 1000;
    if (at < first) return { line: '', value: series[first] ?? 0 };
    const points = [];
    for (let k = first; k <= at && k < n; k += 1) points.push(`${x(k).toFixed(2)},${sparkY(series[k] ?? 0, top).toFixed(2)}`);
    return { line: `M${points.join('L')}`, value: series[at] ?? 0 };
  }

  function bandPath(lower, upper, first, at) {
    if (at < first) return '';
    const n = upper.length;
    const x = (k) => (k / Math.max(n - 1, 1)) * 1000;
    const ks = [];
    for (let k = first; k <= at && k < n; k += 1) ks.push(k);
    const point = (series, k) => `${x(k).toFixed(2)},${(100 - (series[k] ?? 0) * 100).toFixed(2)}`;
    return `M${[...ks.map((k) => point(upper, k)), ...ks.map((k) => point(lower, k)).reverse()].join('L')}Z`;
  }

  /** Builds the four cards; returns painters that redraw them as of a day index. */
  function buildEstimates(report, model) {
    const { meta } = report;
    const days = model.days;
    const last = days.length - 1;
    const index = new Map(days.map((day, k) => [day, k]));
    const byDay = new Map(report.daily.map((row) => [row.period, row]));
    const paidDaily = days.map((day) => paidOf(byDay.has(day) ? [byDay.get(day)] : [], 1, meta.billing)?.usd ?? 0);
    const hasPaid = meta.costIncluded && paidOf(report.daily, 1, meta.billing) !== null;
    const cards = [];
    const card = (label, title) => {
      // Each box with a footnote line under it (empty for most), so the boxes stay level.
      const cell = document.createElement('div');
      cell.className = 'estimate-cell';
      cell.innerHTML = `<div class="estimate"><div class="label">${esc(label)}</div><div class="row"><span class="value num"></span></div><div class="sub"></div><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"></svg></div><div class="foot"></div>`;
      cell.firstChild.title = title;
      cards.push(cell);
      return { value: cell.querySelector('.value'), sub: cell.querySelector('.sub'), svg: cell.querySelector('svg'), foot: cell.querySelector('.foot') };
    };
    const line = (d, ink) => `<path d="${d}" fill="none" style="stroke:${ink}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
    const painters = [];
    const firsts = [];

    {
      // Cumulative cost at API rates (ink) and paid (grey), each a share of its own total;
      // the token total rides along in the sub-line. Tokens only: the token total itself.
      let running = 0;
      const cum = model.values.map((v) => (running += v));
      let paidRunning = 0;
      const paidCum = hasPaid ? paidDaily.map((v) => (paidRunning += v)) : null;
      let tokenRunning = 0;
      const tokenCum = days.map((day) => (tokenRunning += byDay.get(day)?.totalTokens ?? 0));
      const usd = model.unit === 'usd';
      const c = card(usd ? 'Total cost' : 'Tokens', usd
        ? `Cumulative ${report.totals.costSource} cost at API rates${paidCum ? ' (dark) and actually paid (grey), each as a share of its own total' : ''}, ${meta.range.since} to ${days[last]}, the last complete day.`
        : `Cumulative tokens, ${meta.range.since} to ${days[last]}, the last complete day.`);
      firsts.push(0);
      painters.push((at) => {
        const path = cumulativePath(cum, at);
        c.svg.innerHTML = (paidCum ? line(cumulativePath(paidCum, at).line, 'var(--text-muted)') : '') + line(path.line, 'var(--text-primary)');
        c.value.textContent = usd ? compactValue('usd', path.value) : compactTokens(path.value);
        if (!usd) return;
        if (!paidCum) { c.sub.textContent = `${compactTokens(tokenCum[at] ?? 0)} tokens`; return; }
        paidButton.textContent = `paid ≈ ${compactValue('usd', paidCum[at] ?? 0)}`;
      });
      // "paid ≈" opens the per-plan split: on mouse hover, or pinned by a click, tap or Enter.
      let paidButton;
      if (usd && paidCum) {
        c.foot.innerHTML = `<div class="paid"><button type="button" class="paid-toggle" aria-expanded="false" aria-controls="plan-pop"></button><div class="plan-pop" id="plan-pop">${plansTable(report.daily, meta.billing, daysBetween(meta.range.since, meta.range.until) + 1)}</div></div>`;
        const paid = c.foot.querySelector('.paid');
        paidButton = paid.querySelector('button');
        let pinned = false;
        let near = false;
        const sync = () => { paid.classList.toggle('is-open', pinned || near); paidButton.setAttribute('aria-expanded', String(pinned || near)); };
        paidButton.addEventListener('click', () => { pinned = !pinned; sync(); });
        // Hover opens after a short intent delay and closes after a grace, so crossing the box doesn't flash it.
        let wait;
        const hover = (on, ms) => (event) => { if (event.pointerType === 'mouse') { clearTimeout(wait); wait = setTimeout(() => { near = on; sync(); }, ms); } };
        paid.addEventListener('pointerenter', hover(true, 300));
        paid.addEventListener('pointerleave', hover(false, 120));
        paid.addEventListener('focusout', (event) => { if (!paid.contains(event.relatedTarget)) { pinned = false; sync(); } });
        paid.addEventListener('keydown', (event) => { if (event.key === 'Escape') { clearTimeout(wait); pinned = false; near = false; sync(); paidButton.focus(); } });
        document.addEventListener('pointerdown', (event) => { if (!paid.contains(event.target)) { pinned = false; sync(); } });
      }
    }

    // The posterior daily rate, drawn as 36 bars tracing its bell, and the year
    // projected from it: the year's known days plus every other day at the rate.
    {
      const frames = model.values.map((_, day) => estimateFrame(model, day));
      const mean = frames.map((f) => f.mean);
      const sd = frames.map((f) => f.sd);
      const first = Math.min(6, last);
      const year = days[last].slice(0, 4);
      const yearStart = `${year}-01-01`;
      const inYear = daysBetween(yearStart, `${year}-12-31`) + 1;
      let known = 0;
      let knownDays = 0;
      const yearMean = mean.map((rate, day) => {
        if (days[day] >= yearStart) { known += model.values[day]; knownDays += 1; }
        return known + (inYear - knownDays) * rate;
      });
      let lo = Infinity;
      let hi = 0;
      for (let day = first; day <= last; day += 1) {
        lo = Math.min(lo, mean[day] - 2.5 * sd[day]);
        hi = Math.max(hi, mean[day] + 2.5 * sd[day]);
      }
      const span = Math.max(hi - lo, Math.abs(hi) / 20, 1e-9);
      lo = Math.max(lo - span * 0.04, 0);
      hi += span * 0.06;
      const BARS = 36;
      const ticks = Array.from({ length: BARS }, (_, i) => lo + ((i + 0.5) / BARS) * (hi - lo));
      const floor = (hi - lo) / 400;
      const f = frames[last];
      const c = card(model.unit === 'usd' ? 'Daily spend' : 'Daily tokens', `Posterior daily rate ≈ ${compactValue(model.unit, f.mean)} ± ${compactValue(model.unit, 1.96 * f.sd)}; ${f.nEff.toFixed(1)} effective days; flat ${WINDOW_DAYS}-day mean ${compactValue(model.unit, f.flat)}. Days weighted by age (half-life ${HALF_LIFE_DAYS} days). ${year} projected: the year's days in the window plus every other day at that rate. Modelled, not billed.`);
      firsts.push(first);
      // Bars ease toward each new day's bell (time constant TAU), so the shape glides
      // instead of jumping; the numbers update at once. Reduced motion snaps.
      // Columns flush against each other: one continuous bell once grained.
      c.svg.classList.add('grain-plot');
      c.svg.innerHTML = ticks.map((_, i) => `<rect x="${((i / BARS) * 1000).toFixed(1)}" width="${(1000 / BARS + 0.5).toFixed(1)}" y="100" height="0" style="fill:var(--text-primary)"/>`).join('');
      const rects = [...c.svg.children];
      const TAU = 0.12;
      const still = matchMedia('(prefers-reduced-motion: reduce)');
      let shown = null;
      let target = [];
      let raf = 0;
      let then = 0;
      const step = (now) => {
        const k = 1 - Math.exp(-Math.min(0.05, then ? (now - then) / 1000 : 1 / 60) / TAU);
        then = now;
        let moving = false;
        shown = shown.map((h, i) => {
          const n = h + (target[i] - h) * k;
          if (Math.abs(target[i] - n) > 0.05) { moving = true; return n; }
          return target[i];
        });
        rects.forEach((r, i) => { r.setAttribute('height', shown[i].toFixed(2)); r.setAttribute('y', (100 - shown[i]).toFixed(2)); });
        raf = moving ? requestAnimationFrame(step) : (then = 0);
      };
      painters.push((time) => {
        const at = Math.max(first, time);
        const s = Math.max(sd[at], floor);
        target = ticks.map((tick) => Math.exp(-0.5 * ((tick - mean[at]) / s) ** 2) * 100);
        if (!shown || still.matches) { cancelAnimationFrame(raf); shown = target.slice(); then = 0; step(0); }
        else if (!raf) raf = requestAnimationFrame(step);
        c.value.textContent = `≈ ${compactValue(model.unit, mean[at])}`;
        c.foot.textContent = model.unit === 'usd' ? `${year} ≈ ${compactValue('usd', yearMean[at])}` : '';
      });
    }

    if (model.unit === 'usd') {
      // Price per million tokens (cache reads excluded), decayed like the rate, over
      // each agent's decayed share of those tokens: if the price moves with the
      // shading, the mix changed, not the prices.
      const cost = days.map(() => 0);
      const tokens = days.map(() => 0);
      const byVendor = new Map();
      const names = new Map();
      const vendorCost = new Map();
      for (const row of report.daily) {
        const k = index.get(row.period);
        if (k === undefined) continue;
        cost[k] += row.totalCost ?? 0;
        tokens[k] += row.inputTokens + row.outputTokens + row.cacheCreationTokens;
        for (const one of row.modelBreakdowns) {
          const agent = one.agents?.[0] ?? one.provider;
          const vendor = vendorOf(agent);
          if (!names.has(vendor)) names.set(vendor, agent);
          vendorCost.set(vendor, (vendorCost.get(vendor) ?? 0) + (one.cost ?? 0));
          const series = byVendor.get(vendor) ?? days.map(() => 0);
          series[k] += one.inputTokens + one.outputTokens + one.cacheCreationTokens;
          byVendor.set(vendor, series);
        }
      }
      const decay = (values, d) => {
        let sum = 0;
        for (let k = Math.max(0, d - WINDOW_DAYS + 1); k <= d; k += 1) sum += 0.5 ** ((d - k) / HALF_LIFE_DAYS) * (values[k] ?? 0);
        return sum;
      };
      const series = days.map((_, d) => { const t = decay(tokens, d); return t > 0 ? (decay(cost, d) / t) * 1e6 : 0; });
      const first = Math.max(0, tokens.findIndex((t) => t > 0));
      const top = Math.max(...series.slice(first)) * 1.04;
      const order = [...byVendor.keys()].sort((a, b) => (vendorCost.get(b) ?? 0) - (vendorCost.get(a) ?? 0) || a.localeCompare(b));
      const heights = order.map((vendor) => days.map((_, d) => decay(byVendor.get(vendor), d)));
      const stackTop = days.map((_, d) => Math.max(0, (100 - sparkY(series[d], top) - LINE_CLEARANCE) / 100));
      for (const [d] of days.entries()) {
        const height = stackTop[d] * 100;
        const total = heights.reduce((sum, one) => sum + one[d], 0) || 1;
        for (const one of heights) if ((one[d] / total) * height < BAND_FLOOR) one[d] = 0;
      }
      const kept = days.map((_, d) => heights.reduce((sum, one) => sum + one[d], 0) || 1);
      let floor = days.map(() => 0);
      const bands = order.map((vendor, i) => {
        const lower = floor;
        const upper = days.map((_, d) => lower[d] + (heights[i][d] / kept[d]) * stackTop[d]);
        floor = upper;
        return { lower, upper, colour: vendorColour(vendor), name: canonicalName(names.get(vendor) ?? vendor) };
      });
      const c = card('Price per M tokens', `API-rate cost per million tokens (input, output and cache writes; cache reads excluded, their cost included), decayed with a ${HALF_LIFE_DAYS}-day half-life over ${WINDOW_DAYS} days. Shaded: each agent's share of those tokens, decayed the same way. Derived, not billed.`);
      c.svg.classList.add('grain-plot');
      firsts.push(first);
      painters.push((at) => {
        const path = levelPath(series, first, top, at);
        c.svg.innerHTML = bands.map((b) => `<path d="${bandPath(b.lower, b.upper, first, at)}" style="${paint(b.colour).replace(/;stroke.*$/, '')}"><title>${esc(b.name)}: share of tokens</title></path>`).join('') + line(path.line, 'var(--text-primary)');
        c.value.textContent = `${compactValue('usd', path.value)} / M`;
      });

      {
        // Total tokens: the cumulative token count, as the first box draws cost.
        let running = 0;
        const tok = days.map((day) => (running += byDay.get(day)?.totalTokens ?? 0));
        const t = card('Total tokens', `Cumulative tokens, ${meta.range.since} to ${days[last]}, the last complete day.`);
        firsts.push(0);
        painters.push((at) => {
          const path = cumulativePath(tok, at);
          t.svg.innerHTML = line(path.line, 'var(--text-primary)');
          t.value.textContent = compactTokens(path.value);
        });
      }

      if (hasPaid) {
        // Plan leverage: what the usage would have cost at API rates over what was paid.
        let api = 0;
        let out = 0;
        const lev = days.map((_, d) => { api += cost[d]; out += paidDaily[d]; return out > 0 ? api / out : 0; });
        const lfirst = Math.max(0, lev.findIndex((v) => v > 0));
        const ltop = Math.max(...lev.slice(lfirst)) * 1.04;
        const l = card('Plan leverage', `Cumulative API-rate cost over cumulative actually paid, ${meta.range.since} to ${days[last]}. Modelled from the stated plans; not a bill.`);
        firsts.push(lfirst);
        painters.push((at) => {
          const path = levelPath(lev, 0, ltop, at);
          l.svg.innerHTML = line(path.line, 'var(--text-primary)');
          l.value.textContent = `${path.value.toFixed(1)}×`;
        });
      }
    }

    $('estimates').replaceChildren(...cards);
    // The one large as-of date, in the figure's caption; its width is reserved in CSS.
    const date = $('asof-day');
    $('asof').hidden = false;
    return { days, first: Math.max(...firsts), last, paint: (at) => { date.textContent = shortDate(days[at]); for (const p of painters) p(at); } };
  }

  // ---- Time scrub (aiusage estimateScript) ------------------------------------

  /**
   * The boxes, the plot and the table share one as-of day. A focused zone takes
   * the wheel (down or left is back in time, 40 px a day), a sideways wheel scrubs
   * on hover, a drag scrubs anywhere (8 px a day), and the arrow, Page and
   * Home/End keys step it. At either end a fresh wheel goes back to the page.
   * The day follows on a critically damped spring, or jumps under reduced motion.
   */
  function scrub(zones, first, last, paint) {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const omega = 16;
    let at = last;
    let target = last;
    let velocity = 0;
    let frame = 0;
    let then = 0;
    let held = -Infinity;
    let shown = null;
    const draw = () => {
      const day = Math.round(at);
      if (day !== shown) paint((shown = day));
    };
    const tick = (now) => {
      const dt = Math.min(0.05, then ? (now - then) / 1000 : 1 / 60);
      then = now;
      if (still.matches) { at = target; velocity = 0; } else {
        velocity += (omega * omega * (target - at) - 2 * omega * velocity) * dt;
        at += velocity * dt;
      }
      if (Math.abs(target - at) < 0.001 && Math.abs(velocity) < 0.01) { at = target; velocity = 0; }
      draw();
      if (at === target && velocity === 0) { frame = 0; then = 0; } else frame = requestAnimationFrame(tick);
    };
    let touched = false;
    const go = (to) => {
      target = Math.min(last, Math.max(first, to));
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const wheel = (event, delta) => {
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const next = Math.min(last, Math.max(first, target + (delta * scale) / 40));
      if (next === target && event.timeStamp - held > 300) return;
      held = event.timeStamp;
      event.preventDefault();
      go(next);
    };
    // The wheel scrubs only over a zone: sideways always; vertically on the dashboard (where the page
    // doesn't scroll) or once the zone has focus. Elsewhere the wheel stays the page's.
    const names = ['Estimates', 'Usage chart', 'Usage table'];
    zones.forEach((zone, i) => {
      zone.tabIndex = 0;
      zone.classList.add('scrub');
      if (!zone.getAttribute('role')) zone.setAttribute('role', 'group');
      zone.setAttribute('aria-label', `${names[i]}. Arrow keys move the as-of day`);
      zone.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home End');
      zone.title = 'Scroll, drag or use the arrow keys to move the as-of day';
      zone.addEventListener('wheel', (event) => {
        touched = true;
        const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
        if (sideways) wheel(event, event.deltaX);
        else if (DASHBOARD.matches || document.activeElement === zone) wheel(event, -event.deltaY);
      }, { passive: false });
      // A pointer-given focus shows no frame; a key brings it back.
      zone.addEventListener('blur', () => { delete zone.dataset.pointer; });
      zone.addEventListener('keydown', (event) => {
        touched = true;
        delete zone.dataset.pointer;
        const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 }[event.key];
        if (event.key === 'Home') go(first); else if (event.key === 'End') go(last); else if (by) go(Math.round(target) + by); else return;
        event.preventDefault();
      });
      let drag = null;
      zone.addEventListener('pointerdown', (event) => {
        touched = true;
        if (event.button !== 0 || event.target.closest('button, a, .plan-pop')) return;
        if (event.pointerType === 'mouse') event.preventDefault();
        zone.dataset.pointer = '';
        zone.focus({ preventScroll: true });
        drag = { x: event.clientX, from: target, id: event.pointerId };
      });
      zone.addEventListener('pointermove', (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        if (!zone.hasPointerCapture(event.pointerId) && Math.abs(event.clientX - drag.x) > 4) zone.setPointerCapture(event.pointerId);
        go(drag.from + (event.clientX - drag.x) / 8);
      });
      for (const type of ['pointerup', 'pointercancel']) zone.addEventListener(type, () => { drag = null; });
    });
    paint((shown = last));
    go(last);
    // First visit only: the day steps back a few and returns on the scrub's own spring, to show time moves.
    if (!still.matches && !localStorage.getItem('usage-nudged') && last - first > 3) {
      localStorage.setItem('usage-nudged', '1');
      setTimeout(() => { if (touched) return; go(last - 3); setTimeout(() => { if (!touched) go(last); }, 450); }, 600);
    }
  }

  // ---- Per-period chart --------------------------------------------------------

  function niceStep(max) {
    if (max <= 0) return 1;
    const rough = max / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    for (const factor of [1, 2, 2.5, 5, 10]) if (magnitude * factor >= rough) return magnitude * factor;
    return magnitude * 10;
  }
  const axisMax = (max) => { const step = niceStep(max); return Math.max(step, Math.ceil(max / step) * step); };

  function setupChart(report, rows, series, billed, billers) {
    const usd = report.meta.costIncluded;
    // [key, tab label, hover title, series, the series' field drawn].
    const views = [
      ['tokens', 'Tokens', 'Tokens per period, by series', series, 'tokens'],
      ...(usd ? [['cost', 'API value', 'What the usage would cost at API rates, by who bills it: an agent under its company, pi under OpenRouter as the report states', billers, 'cost']] : []),
      ...(billed ? [['billed', 'Billed', 'What was paid under the stated plans: metered and credits at API cost, a subscription its daily fee on each day with usage', series, 'billed']] : []),
    ];
    let view = views[0];
    const tabs = $('tabs');
    tabs.innerHTML = views.map(([key, label, title]) => `<button type="button" data-view="${key}" title="${esc(title)}">${esc(label)}</button>`).join('');
    const figure = $('chart');
    let asOf;
    let shownRows = rows;
    const legend = () => {
      // Each series' amount summed through the as-of day; the whole window at the end.
      const upTo = rows.filter((row) => asOf === undefined || row.period <= asOf).length;
      const through = (values, n = upTo) => values.slice(0, n).reduce((sum, v) => sum + v, 0);
      const [key, , , list, field] = view;
      // One row: the four largest over the whole window, so the set holds still while scrubbing.
      const top = list.map((s) => [s, through(s[field], Infinity)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s]) => s);
      $('legend').innerHTML = top.map((s) => `<li>${mark(s.vendor, s.colour)}<span title="${esc(s.label)}">${esc(s.label)}</span><span class="amount">${(field === 'tokens' ? compactTokens : wholeUsd)(through(s[field]))}</span></li>`).join('');
    };
    /** The scrub head on the as-of day's bar (the newest at the end); a day without usage sits between its neighbours. */
    const place = () => {
      const head = figure.querySelector('.asof');
      if (!head) return;
      const k = asOf === undefined ? shownRows.length - 1 : shownRows.findLastIndex((row) => row.period <= asOf);
      const exact = asOf === undefined || (k >= 0 && (shownRows[k].period === asOf || shownRows !== rows));
      head.setAttribute('transform', `translate(${(Number(head.dataset.left) + Number(head.dataset.slot) * (exact ? k : k + 0.5)).toFixed(2)} 0)`);
    };
    const draw = () => {
      for (const button of tabs.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.view === view[0]));
      const width = Math.max(260, Math.floor(figure.clientWidth));
      // Bars may overflow the plot up to the boxes above, through the section's top margin.
      const section = figure.parentElement;
      figure.innerHTML = chartSvg(rows, view, width, figure.getBoundingClientRect().top - section.getBoundingClientRect().top + parseFloat(getComputedStyle(section).marginTop));
      shownRows = rows;
      place();
      legend();
    };
    tabs.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      view = views.find(([key]) => key === button.dataset.view);
      draw();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) figure.lastElementChild?.animate({ opacity: [0, 1] }, { duration: 150, easing: 'ease-out' });
    });
    let width = 0;
    new ResizeObserver(() => {
      if (figure.clientWidth !== width) { width = figure.clientWidth; draw(); }
    }).observe(figure);
    DASHBOARD.addEventListener('change', draw);
    draw();
    return (day) => { asOf = day; place(); legend(); };
  }

  /** One stacked bar per period with usage (an ordinal axis, as aiusage's figure draws it). */
  function chartSvg(rows, [view, title, , series, field], width, room = 0) {
    const height = DASHBOARD.matches ? 160 : 230;
    // The plot box spans the figure, flush with the boxes above; the value labels hang in the gutter to its left.
    const box = { left: 0.5, right: width - 0.5, top: 8, bottom: height - 24 };
    const slot = (box.right - box.left) / Math.max(1, rows.length);
    const barWidth = slot < 3 ? slot : Math.max(2, Math.min(22, slot * 0.62));
    const centre = (i) => box.left + slot * (i + 0.5);
    const parts = [];
    // The axis tops at the 98th percentile of the bars; an outlier above it overflows the plot, drawn but not hit-tested.
    const totals = rows.map((_, i) => series.reduce((sum, s) => sum + Math.max(0, s[field][i]), 0)).filter((v) => v > 0).sort((a, b) => a - b);
    const max = axisMax(totals[Math.min(totals.length - 1, Math.floor(totals.length * 0.98))] ?? 0);
    const format = field === 'tokens' ? compactTokens : wholeUsd;
    const y = (v) => box.bottom - (v / (max || 1)) * (box.bottom - box.top);
    const step = niceStep(max);
    // The scrub head: a column under the bars, a caret above the plot and one on the axis.
    const mid = (slot / 2).toFixed(2);
    parts.push(`<g class="asof" data-left="${box.left}" data-slot="${slot}"><rect x="0" y="${box.top}" width="${Math.max(slot, 2).toFixed(2)}" height="${box.bottom - box.top}"/><path class="head" d="M${mid} ${box.top - 1}l-4 -6h8zM${mid} ${box.bottom + 1}l-4 6h8z"/></g>`);
    parts.push(`<rect class="frame" x="${box.left}" y="${box.top}" width="${box.right - box.left}" height="${box.bottom - box.top}"/>`, '<g class="grid">');
    for (let v = 0; v <= max + step / 2; v += step) {
      const at = y(v).toFixed(1);
      parts.push(`<line x1="${box.left}" y1="${at}" x2="${box.right}" y2="${at}"/><text x="${box.left - 8}" y="${(Number(at) + 3.5).toFixed(1)}" text-anchor="end">${esc(format(v))}</text>`);
    }
    parts.push('</g>');
    // A bar taller than the room is interrupted: a gap of dots under an angled ink stroke, a stub up to the ceiling, its value beside it.
    const ceiling = -room;
    const gapTop = ceiling + Math.max(8, (box.top - ceiling) * 0.45);
    const cut = gapTop + 14;
    const labelled = [];
    rows.forEach((row, i) => {
      const x = (centre(i) - barWidth / 2).toFixed(2);
      const total = series.reduce((sum, s) => sum + Math.max(0, s[field][i]), 0);
      const broken = y(total) < ceiling;
      const yc = (v) => (broken ? Math.max(cut, y(v)) : y(v));
      const segs = [];
      let base = 0;
      let top = null;
      for (const s of series) {
        const v = Math.max(0, s[field][i]);
        if (v <= 0) continue;
        if (yc(base) > yc(base + v) || !broken) segs.push(`<rect x="${x}" y="${yc(base + v).toFixed(2)}" width="${barWidth.toFixed(2)}" height="${Math.max(0.6, yc(base) - yc(base + v)).toFixed(2)}" style="${paint(s.colour)};pointer-events:none"/>`);
        base += v;
        top = s.colour;
      }
      if (broken) {
        const c = centre(i);
        const half = barWidth / 2;
        // Labels sit right of their bar (left at the plot's edge), each in the first row clear of the others.
        const text = format(total);
        const w = text.length * 6;
        const x0 = c + half + 3 + w <= box.right ? c + half + 3 : c - half - 3 - w;
        let row = 0;
        while (labelled.some((l) => l.row === row && x0 < l.x1 + 4 && l.x0 < x0 + w + 4)) row += 1;
        labelled.push({ x0, x1: x0 + w, row });
        segs.push(`<g class="break"><rect x="${x}" y="${ceiling}" width="${barWidth.toFixed(2)}" height="${(gapTop - ceiling).toFixed(2)}" style="${paint(top)}"/>${[3, 6, 9].map((d) => `<circle cx="${c.toFixed(2)}" cy="${(gapTop + d).toFixed(2)}" r="0.9"/>`).join('')}<line x1="${(c - half - 2).toFixed(2)}" y1="${(cut + 1.5).toFixed(2)}" x2="${(c + half + 2).toFixed(2)}" y2="${(cut - 2.5).toFixed(2)}"/><text x="${x0.toFixed(2)}" y="${(ceiling + 7 + row * 11).toFixed(2)}">${esc(text)}</text></g>`);
      }
      const tip = format(base);
      parts.push(`<g><title>${esc(`${row.period}: ${tip}`)}</title><rect x="${(centre(i) - slot / 2).toFixed(2)}" y="${box.top}" width="${slot.toFixed(2)}" height="${box.bottom - box.top}" fill="transparent"/>${segs.join('')}</g>`);
    });
    parts.push(`<line class="axis" x1="${box.left}" y1="${box.bottom}" x2="${box.right}" y2="${box.bottom}"/>`);
    // At most one date per ~85px; the last one only when the stride leaves it room.
    const labels = Math.max(2, Math.floor((box.right - box.left) / 85));
    const stride = Math.max(1, Math.ceil(rows.length / labels));
    const last = rows.length - 1;
    const labelLast = (last % stride) * slot >= 85;
    rows.forEach((row, i) => {
      if (i % stride !== 0 && !(i === last && labelLast)) return;
      const at = Math.min(Math.max(centre(i), box.left + 28), box.right - 28);
      parts.push(`<text x="${at.toFixed(1)}" y="${box.bottom + 16}" text-anchor="middle">${esc(row.period)}</text>`);
    });
    const label = `${title} per period${view === 'cost' ? ', stacked by billing provider' : ', stacked by series'}`;
    // The plot area carries the dot matrix (as do the boxes).
    const plot = `<div class="plot-dots" style="left:${box.left}px;top:${box.top}px;width:${box.right - box.left}px;height:${box.bottom - box.top}px"></div>`;
    return `${plot}<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(label)}">${parts.join('')}</svg>`;
  }

  // ---- Period table --------------------------------------------------------------

  const SHOWN = 31;

  /**
   * A figure's composition as a small treemap, the figure printed over it. Parts
   * ({ value, label, style }) keep their order, each slicing the remaining box along its
   * longer side, so a sliver beside a large part stays visible.
   */
  function treemap(parts, text) {
    const label = `<span class="tm-label">${text}</span>`;
    const shown = parts.filter((part) => part.value > 0);
    const sum = shown.reduce((acc, part) => acc + part.value, 0);
    if (sum <= 0) return `<span class="tm">${label}</span>`;
    const name = (part) => `${part.group && part.group !== part.label ? `${part.group}: ` : ''}${part.label} ${percent(part.value / sum)}`;
    // Parts sharing a `group` (a vendor) sit together, groups largest first, each its own
    // column with a gap between (usage.css); inside one, the parts slice as before.
    const groups = new Map();
    for (const part of shown) groups.set(part.group, [...(groups.get(part.group) ?? []), part]);
    const columns = [...groups.values()].map((members) => [members, members.reduce((acc, part) => acc + part.value, 0)]).sort((a, b) => b[1] - a[1]);
    const svgs = columns.map(([members, total]) => {
      let left = total;
      let box = { x: 0, y: 0, w: 100, h: 100 };
      const rects = members.map((part) => {
        const f = part.value / left;
        left -= part.value;
        // A wide box (the cell is ~4:1, a column its share of that) is cut into columns; a tall rest into rows.
        const wide = box.w * 4 * (total / sum) >= box.h;
        const r = wide ? { ...box, w: box.w * f } : { ...box, h: box.h * f };
        box = wide ? { ...box, x: box.x + r.w, w: box.w - r.w } : { ...box, y: box.y + r.h, h: box.h - r.h };
        return `<rect x="${r.x.toFixed(2)}" y="${r.y.toFixed(2)}" width="${r.w.toFixed(2)}" height="${r.h.toFixed(2)}" style="${part.style}"><title>${esc(name(part))}</title></rect>`;
      });
      return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="flex-grow:${(total / sum).toFixed(5)}" aria-hidden="true">${rects.join('')}</svg>`;
    });
    return `<span class="tm" role="img" aria-label="${esc(`${text}: ${shown.map(name).join(', ')}`)}"><span class="tm-groups">${svgs.join('')}</span>${label}</span>`;
  }

  /** Token classes, cache read first: it is usually the bulk. */
  const tokenParts = (row) => [...TOKEN_CLASSES].reverse().map((k) => ({ value: row[k.key] ?? 0, label: k.label, style: `fill:${k.colour}` }));

  function renderTable(report, rows, series) {
    const { meta, totals } = report;
    const withCost = meta.costIncluded;
    const paidRows = withCost ? rows.map((row) => paidOf([row], 1, meta.billing)?.usd ?? null) : [];
    const withPaid = paidRows.length > 0 && paidRows.every((one) => one !== null);
    const paidTotal = withPaid ? paidOf(rows, daysBetween(meta.range.since, meta.range.until) + 1, meta.billing) : null;
    // Tokens carry their API-rate (virtual) price beside the count; the cost column is what
    // was actually paid, split by series in the chart's colours (its legend is the key):
    // a subscription's share of the days, metered or unplanned series at API rates.
    // Without plans it shows the API cost, split the same way.
    const byS = (value) => series.map((s) => ({ value: value(s), label: s.label, group: groupOf(s.vendor, s.label), style: paint(s.colour) }));
    const plans = meta.billing ?? {};
    // A row's paid parts are the series' billed amounts (render); the Total charges each
    // subscription over the whole window, as paidOf does, and adds plans no series used.
    const paidParts = (i, days) => [
      ...byS((s) => (i != null ? s.billed[i] : plans[s.key]?.kind === 'subscription' ? feePerDay(plans[s.key]) * days : s.billed.reduce((a, v) => a + v, 0))),
      ...(i != null ? [] : Object.entries(plans).filter(([id, plan]) => plan.kind === 'subscription' && !series.some((s) => s.key === id)).map(([id, plan]) => {
        const vendor = vendorOf(id);
        return { value: feePerDay(plan) * days, label: canonicalName(id), group: groupOf(vendor, canonicalName(id)), style: paint(vendorColour(vendor)) };
      })),
    ];
    const costHead = withPaid ? 'Paid' : 'API cost';
    const costCell = (usd, parts, source = '') => (usd == null
      ? `<td class="tm-col num" data-label="${costHead}">${ABSENT}</td>`
      : `<td class="tm-col num" data-label="${costHead}"${source && ` title="Cost: ${esc(source)}"`}>${treemap(parts, wholeUsd(usd))}</td>`);
    const tokenText = (tokens, api) => `${tableTokens(tokens)}${withPaid && api != null ? ` · ${wholeUsd(api)}` : ''}`;
    const models = (ids) => {
      const byName = new Map();
      for (const id of ids) byName.set(displayModel(id), [...(byName.get(displayModel(id)) ?? []), id]);
      const names = [...byName.keys()];
      if (names.length === 0) return '';
      return `<span class="models" title="${esc(ids.join(', '))}">${esc(names.slice(0, 2).join(', '))}${names.length > 2 ? ` +${names.length - 2}<span class="visually-hidden">: ${esc(names.slice(2).join(', '))}</span>` : ''}</span>`;
    };
    // The row's models, largest first, each with its agent's mark and its share of the
    // row's cost (of its tokens where cost is absent); the agents are on hover.
    const mixLine = (row) => {
      const byName = new Map();
      for (const one of row.modelBreakdowns ?? []) {
        const name = displayModel(one.modelName);
        const prev = byName.get(name) ?? { vendor: vendorOf(one.agents?.[0] ?? one.provider), cost: 0, tokens: 0 };
        prev.cost += one.cost ?? 0;
        prev.tokens += one.inputTokens + one.outputTokens + one.cacheCreationTokens + one.cacheReadTokens;
        byName.set(name, prev);
      }
      const key = [...byName.values()].some((m) => m.cost > 0) ? 'cost' : 'tokens';
      const total = [...byName.values()].reduce((sum, m) => sum + m[key], 0);
      if (total <= 0) return '';
      const list = [...byName].sort((a, b) => b[1][key] - a[1][key]);
      const share = (v) => (v / total < 0.01 ? '<1%' : v / total > 0.99 && v < total ? '>99%' : percent(v / total));
      return list.slice(0, 3).map(([name, m]) => `<span class="model">${mark(m.vendor)}${esc(name)} <span class="share">${share(m[key])}</span></span>`).join('') + (list.length > 3 ? `<span class="share">+${list.length - 3}</span>` : '');
    };
    const marks = (names) => `<span class="marks" title="${esc(names.map(canonicalName).join(', '))}">${[...new Set(names.map(vendorOf))].map((v) => mark(v)).join('')}</span>`;
    const body = [...rows].reverse().map((row, i) => {
      const sources = row.metadata.agents.length > 0 ? row.metadata.agents : row.metadata.providers;
      return `<tr data-period="${esc(row.period)}">
<td class="date-col">${esc(row.period)}</td>
<td class="title-col" title="${esc(sources.map(canonicalName).join(', '))}">${mixLine(row) || `${marks(sources)}${esc(sources.map(canonicalName).join(', '))}${models(row.modelsUsed)}`}</td>
${withCost ? (withPaid ? costCell(paidRows[rows.indexOf(row)], paidParts(rows.indexOf(row))) : costCell(costOf(row), byS((s) => s.cost[rows.indexOf(row)]), row.metadata.costSource)) : ''}
<td class="tm-col num" data-label="Tokens" title="${row.totalTokens.toLocaleString('en-US')} tokens">${treemap(tokenParts(row), tokenText(row.totalTokens, costOf(row)))}</td>
</tr>`;
    }).join('');
    $('periods').setAttribute('aria-label', `${periodNoun(report, true)}, newest first`);
    $('periods').innerHTML = `<thead><tr><th>${periodNoun(report, false)}</th><th>Sources and models</th>${withCost ? `<th class="tm-col">${costHead}</th>` : ''}<th class="tm-col">${withPaid ? 'Tokens · API cost' : 'Tokens'}</th></tr></thead>
<tbody>${body}</tbody>
<tfoot><tr><td>Total</td><td></td>${withCost ? (withPaid ? costCell(paidTotal.usd, paidParts(null, daysBetween(meta.range.since, meta.range.until) + 1)) : costCell(totals.totalCost ?? null, byS((s) => s.costTotal), totals.costSource)) : ''}<td class="tm-col num" data-label="Tokens">${treemap(tokenParts(totals), tokenText(totals.totalTokens, totals.totalCost))}</td></tr></tfoot>`;
    // The table follows the as-of day: it is the top row; at the end every row shows,
    // today's partial one included. Past SHOWN rows, the rest wait behind "Show all".
    const trs = [...$('periods').tBodies[0].rows];
    const more = $('more');
    let expanded = false;
    let asOf;
    const apply = () => {
      const all = expanded || DASHBOARD.matches;
      let kept = 0;
      for (const tr of trs) {
        const later = asOf !== undefined && tr.dataset.period > asOf;
        tr.hidden = later || (!all && kept >= SHOWN);
        if (!later) kept += 1;
      }
      more.hidden = all || kept <= SHOWN;
      // Dashboard: only the rows that fit whole, so the Total follows the last at a row's gap.
      const first = trs.find((tr) => !tr.hidden);
      if (!DASHBOARD.matches || !first) return;
      const table = $('periods');
      let fit = Math.floor(($('table-scrub').clientHeight - table.tHead.offsetHeight - table.tFoot.offsetHeight) / first.offsetHeight);
      for (const tr of trs) if (!tr.hidden && (fit -= 1) < 0) tr.hidden = true;
    };
    DASHBOARD.addEventListener('change', apply);
    new ResizeObserver(apply).observe($('table-scrub'));
    more.textContent = `Show all ${rows.length} ${periodNoun(report, true).toLowerCase()}`;
    // Focus moves to the first newly shown row, and the shown rows fade in, a few at a time.
    more.onclick = () => {
      const before = trs.filter((tr) => tr.hidden);
      expanded = true;
      apply();
      const shown = before.filter((tr) => !tr.hidden);
      shown[0]?.setAttribute('tabindex', '-1');
      shown[0]?.focus();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        shown.slice(0, 12).forEach((tr, i) => tr.animate({ opacity: [0, 1], translate: ['0 4px', '0 0'] }, { duration: 200, delay: i * 15, easing: 'ease-out', fill: 'backwards' }));
      }
    };
    apply();
    return (day) => { asOf = day; apply(); };
  }

  // ---- Grain ---------------------------------------------------------------------

  /**
   * The surfaces (the daily-rate bell, the price bands, the table's treemaps) come out as
   * dithered 2px cells, like the front page's photos: each svg's filled shapes are rasterised
   * into a canvas a little larger than the plot, thresholded against Bayer order plus noise,
   * with cells scattered past the edges, some salt and pepper and jittered colour. Movement
   * (shapes changing, the as-of day moving, the page scrolling) stirs the grain and widens
   * the scatter; at rest it settles into a still texture. The svgs stay, transparent, for their titles.
   */
  const CELL = 2;
  const SPILL = 6; // cells of room around a plot for the scatter
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const hash = (x, y, s) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const surfaces = [];
  const inks = new Map();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let stir = 0;
  let loop = 0;
  let then = 0;
  let seeds = 0;

  function wake(s) {
    if (s) s.dirty = true;
    if (!loop) loop = requestAnimationFrame(grainFrame);
  }

  function stirUp(amount) {
    stir = Math.min(1, stir + amount);
    wake();
  }

  function grain(host, frame, svgs) {
    const canvas = document.createElement('canvas');
    canvas.className = 'grain';
    canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    for (const svg of svgs) svg.classList.add('grain-src');
    const src = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const s = { host, frame, svgs, canvas, ctx: canvas.getContext('2d'), src, prev: null, energy: 0, dirty: true, moving: false, w: 0, h: 0, at: '' };
    surfaces.push(s);
    const watch = new MutationObserver(() => wake(s));
    for (const svg of svgs) watch.observe(svg, { childList: true, subtree: true, attributes: true, attributeFilter: ['d', 'x', 'y', 'width', 'height', 'style'] });
    new ResizeObserver(() => wake(s)).observe(frame);
  }

  function ink(el) {
    const key = el.getAttribute('style') ?? '';
    if (!inks.has(key)) inks.set(key, getComputedStyle(el).fill);
    return inks.get(key);
  }

  function grainDraw(s, F, seed) {
    const w = Math.ceil(F.width / CELL) + 2 * SPILL;
    const h = Math.ceil(F.height / CELL) + 2 * SPILL;
    if (w !== s.w || h !== s.h) {
      s.w = s.canvas.width = s.src.canvas.width = w;
      s.h = s.canvas.height = s.src.canvas.height = h;
      s.canvas.style.width = `${w * CELL}px`;
      s.canvas.style.height = `${h * CELL}px`;
      s.prev = null;
    }
    const H = s.host.getBoundingClientRect();
    const at = `${F.left - H.left - s.host.clientLeft - SPILL * CELL}px ${F.top - H.top - s.host.clientTop - SPILL * CELL}px`;
    if (at !== s.at) { [s.canvas.style.left, s.canvas.style.top] = (s.at = at).split(' '); }
    const g = s.src;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    for (const svg of s.svgs) {
      const R = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      if (!R.width || !R.height || !vb?.width) continue;
      const ox = (R.left - F.left) / CELL + SPILL;
      const oy = (R.top - F.top) / CELL + SPILL;
      const sx = R.width / CELL / vb.width;
      const sy = R.height / CELL / vb.height;
      g.save();
      g.beginPath();
      g.rect(ox, oy, R.width / CELL, R.height / CELL);
      g.clip();
      g.setTransform(sx, 0, 0, sy, ox - vb.x * sx, oy - vb.y * sy);
      for (const el of svg.children) {
        let path;
        if (el.tagName === 'rect') {
          path = new Path2D();
          path.rect(el.x.baseVal.value, el.y.baseVal.value, el.width.baseVal.value, el.height.baseVal.value);
        } else if (el.tagName === 'path' && el.getAttribute('fill') !== 'none') path = new Path2D(el.getAttribute('d') ?? '');
        else continue;
        g.fillStyle = ink(el);
        g.fill(path);
      }
      g.restore();
    }
    const src = g.getImageData(0, 0, w, h).data;
    // Movement: the share of coverage that changed since the last frame.
    if (s.prev) {
      let d = 0;
      for (let i = 3; i < src.length; i += 4) d += Math.abs(src[i] - s.prev[i]);
      s.energy = Math.max(s.energy, Math.min(1, (d / 255 / (w * h)) * 14));
    }
    s.prev = src;
    const e = calm.matches ? 0 : Math.min(1, s.energy + stir);
    const jump = 0.06 + 0.4 * e;
    const reach = 1 + Math.round(4 * e);
    const drop = 0.02 + 0.1 * e;
    const salt = 0.012 + 0.03 * e;
    const tone = 0.2 + 0.35 * e;
    const out = s.ctx.createImageData(w, h);
    const o = out.data;
    const k0 = seed * 8;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let px = x;
        let py = y;
        if (hash(x, y, k0) < jump) {
          px = Math.min(w - 1, Math.max(0, x + Math.round((hash(x, y, k0 + 1) * 2 - 1) * reach)));
          py = Math.min(h - 1, Math.max(0, y + Math.round((hash(x, y, k0 + 2) * 2 - 1) * reach)));
        }
        const j = (py * w + px) * 4;
        const a = src[j + 3] / 255;
        if (a === 0) continue;
        const n = hash(x, y, k0 + 3);
        if (a < BAYER[((y & 3) << 2) | (x & 3)] * 0.4 + n * 0.6 || hash(x, y, k0 + 4) < drop) continue;
        const i = (y * w + x) * 4;
        const pepper = hash(x, y, k0 + 5);
        if (pepper < salt) {
          o[i] = o[i + 1] = o[i + 2] = pepper < salt / 2 ? 0 : 255;
        } else {
          // Brightness and a little hue wander per cell.
          const lum = 1 + (n - 0.5) * tone;
          for (let c = 0; c < 3; c += 1) o[i + c] = src[j + c] * (lum + (hash(x, y, k0 + 6 + c) - 0.5) * tone * 0.5);
        }
        o[i + 3] = 255;
      }
    }
    s.ctx.putImageData(out, 0, 0);
  }

  function grainFrame(now) {
    loop = 0;
    const dt = then ? Math.min(0.1, (now - then) / 1000) : 1 / 60;
    then = now;
    const fade = Math.exp(-dt / 0.35);
    stir *= fade;
    let busy = stir > 0.01;
    for (const s of surfaces) {
      s.energy *= fade;
      const F = s.frame.getBoundingClientRect();
      if (!F.width || !F.height || F.bottom < -40 || F.top > innerHeight + 40) continue;
      const live = !calm.matches && s.energy + stir > 0.01;
      if (!s.dirty && !live && !s.moving) continue;
      s.dirty = false;
      grainDraw(s, F, live ? (seeds += 1) : 0);
      s.moving = live;
      busy ||= live || s.energy > 0.01;
    }
    if (busy) loop = requestAnimationFrame(grainFrame); else then = 0;
  }

  addEventListener('scroll', (event) => {
    const y = event.target === document ? scrollY : 0;
    stirUp(Math.max(0.08, Math.abs(y - (stirUp.y ?? y)) / 300));
    stirUp.y = y;
  }, { passive: true, capture: true });
  addEventListener('resize', () => surfaces.forEach(wake));
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { inks.clear(); surfaces.forEach(wake); });

  // ---- Sources, notices and method -----------------------------------------------

  /** Port of figure.ts captionLines: what keeps the numbers from being over-read. */
  function captionLines(report, rows, series, noun) {
    const { meta, totals } = report;
    const lines = [];
    lines.push(meta.costIncluded
      ? `Cost provenance: ${totals.costSource}. Reported: billed by platform. Allocated: billed coarser and split by derived cost. Imported: restated from ccusage calculation. Calculated: tokens × unit price.`
      : 'Tokens only (--no-cost): cost was not collected, so none is plotted.');
    lines.push('Token counts are not comparable across models: cache reads and output tokens share a unit, but differ greatly in cost.');
    if (series.length === 0) lines.push(`No ${noun} breakdown was available, so no series could be drawn.`);
    if (meta.granularity === 'daily' && rows.length > 0 && rows.length < daysBetween(meta.range.since, meta.range.until) + 1) {
      lines.push('The chart shows only periods with recorded usage. Inactive periods are omitted, so horizontal spacing reflects period count rather than elapsed time.');
    }
    const notReported = meta.providers.filter((p) => p.status !== 'ok');
    if (notReported.length > 0) lines.push(`Partially reported or absent: ${notReported.map((p) => `${p.label} (${p.status})`).join(', ')}. A missing source is unknown, not zero.`);
    const unattributed = meta.unattributedCost.reduce((sum, e) => sum + e.cost, 0);
    if (unattributed > 0) lines.push(`Excluded from the chart: ${wholeUsd(unattributed)} of billed cost for non-token items (web search, code execution, session fees).`);
    if (meta.priceSources.length > 0) lines.push(`Unit prices: ${meta.priceSources.join(', ')}.`);
    const local = meta.providers.find((p) => p.id === 'ccusage');
    if (meta.costIncluded && local && local.recordCount > 0) {
      const kept = meta.notices.some((n) => n.code === 'local-ledger-used') ? ' Rows kept in the local ledger carry the prices in force when they were recorded.' : '';
      lines.push(`Local agent cost is priced at today's unit prices, not those in force on the day.${kept}`);
    }
    const c = report.statistics?.concentration;
    if (c && c.activePeriods >= 2) {
      const pn = periodNoun(report, false).toLowerCase();
      lines.push(`Concentration: ${percent(c.topShare)} of ${c.measure === 'cost' ? 'spend' : 'tokens'} fell in the single busiest ${pn}, half of it in ${c.periodsForHalf} of ${c.activePeriods} active ${pn}s, and ${percent(c.topDecileShare)} in the busiest ${c.topDecilePeriods}.`);
    }
    if (Object.keys(meta.billing ?? {}).length > 0) lines.push('"Paid" applies the billing plans stated in the report (meta.billing): configuration, not measured. A subscription counts its fee over the whole window, used or not; usage billed beyond a plan is reported by no API.');
    return lines;
  }

  /** A price source as its name, linked: `openrouter:https://…` to its URL, `litellm@2026-12-10` to litellm's price table. */
  const LITELLM = 'https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json';
  const priceSource = (src) => {
    const m = /^([^:@]+)(?::(https?:\/\/\S+)|@(\S+))?$/.exec(src);
    if (!m) return esc(src);
    const href = m[2] ?? (m[1] === 'litellm' ? LITELLM : null);
    return href ? `<a href="${esc(href)}" title="${esc(src)}">${esc(m[1])}</a>` : `<span title="${esc(src)}">${esc(m[1])}</span>`;
  };

  /* Desktop: sources and run facts fill the sidebar's first screen, notices and method start just below it. */
  function fold() {
    const prov = $('provenance'), bar = prov.closest('.site-sidebar');
    prov.style.minHeight = '';
    if (!matchMedia('(min-width: 900px)').matches) return;
    prov.style.minHeight = `${bar.clientHeight - prov.offsetTop}px`;
  }
  addEventListener('resize', () => { if ($('provenance').firstChild) fold(); });

  function renderProvenance(report, rows, series, noun, url) {
    const { meta } = report;
    const cost = (usd) => (meta.costIncluded && usd != null ? wholeUsd(usd) : meta.costIncluded ? ABSENT : '');
    const line = (cls, label, usd, count) => `<li class="${cls}"><span class="src">${esc(label)}</span><span class="src-sub num">${cost(usd)}</span><span class="src-sub num">${count}</span></li>`;
    // Every source as a part (platforms, and local agents split by agent from the rows that come from local logs only; rows mixing sources stay in the remainder, so the parts add up to the source's total), collapsed by company.
    const parts = [];
    const add = (group, label, usd, count) => parts.push({ group, label, usd, count });
    for (const p of meta.providers) {
      const usd = p.totalCost == null || p.costSource === 'unavailable' ? null : p.totalCost;
      if (p.id === 'openrouter' && usd != null && report.daily) {
        // Speech models as sub-items, told apart by their OpenRouter id; the rest is text.
        const audio = { Transcription: 0, Voice: 0 };
        report.daily.forEach((day) => day.modelBreakdowns?.forEach((m) => m.agentBreakdowns?.forEach((a) => {
          if (a.providers?.length !== 1 || a.providers[0] !== 'openrouter') return;
          const id = a.models?.[0] ?? '';
          const kind = /transcri|scribe|whisper/.test(id) ? 'Transcription' : /tts|voice|speech|fish-audio|elevenlabs|aura|kokoro|orpheus|csm-1b|seed-audio/.test(id) ? 'Voice' : null;
          if (kind) audio[kind] += a.cost ?? 0;
        })));
        add('OpenRouter', 'Text', usd - audio.Transcription - audio.Voice, `${p.recordCount.toLocaleString('en-US')} rows`);
        for (const [label, cost] of Object.entries(audio)) if (cost >= 0.5) add('OpenRouter', label, cost, '');
        continue;
      }
      if (vendorOf(p.id) !== 'local' || !report.daily) { add(groupOf(vendorOf(p.id), p.label), p.label, usd, `${p.recordCount.toLocaleString('en-US')} rows`); continue; }
      const byAgent = new Map();
      report.daily.forEach((day) => day.agentBreakdowns?.forEach((a) => {
        if (a.providers?.length !== 1 || a.providers[0] !== p.id) return;
        const seen = byAgent.get(a.id) ?? { days: 0, cost: 0 };
        byAgent.set(a.id, { days: seen.days + 1, cost: seen.cost + (a.cost ?? 0) });
      }));
      for (const [id, v] of byAgent) add(groupOf(vendorOf(id), 'Other local agents'), canonicalName(id), v.cost, `${v.days} ${v.days === 1 ? 'day' : 'days'}`);
      const rest = (p.totalCost ?? 0) - [...byAgent.values()].reduce((sum, v) => sum + v.cost, 0);
      if (meta.costIncluded && rest >= 0.5) add('Other local agents', 'Unattributed', rest, '');
    }
    const groups = new Map();
    for (const part of parts) groups.set(part.group, [...(groups.get(part.group) ?? []), part]);
    const total = (list) => (list.some((x) => x.usd != null) ? list.reduce((sum, x) => sum + (x.usd ?? 0), 0) : null);
    const sources = `<ul class="sources">${[...groups].sort((a, b) => (a[0] === 'Other local agents') - (b[0] === 'Other local agents') || (total(b[1]) ?? 0) - (total(a[1]) ?? 0)).map(([group, list]) => {
      list.sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
      const sub = list.length > 1 ? list.map((x) => line('src-part', x.label, x.usd, x.count)).join('') : '';
      return line('', group, total(list), list.length > 1 ? '' : list[0].count) + sub;
    }).join('')}</ul>`;
    const notices = meta.notices.length === 0
      ? '<p>None.</p>'
      : `<ul class="notices">${meta.notices.map((n) => `<li><code>${esc(n.code)}</code> <span class="level">${esc([n.level, n.provider].filter(Boolean).join(' · '))}</span><span class="msg">${esc(n.message)}</span></li>`).join('')}</ul>`;
    const generated = new Date(meta.generatedAt);
    const { totals } = report;
    const inputSide = totals.inputTokens + totals.cacheCreationTokens + totals.cacheReadTokens;
    const facts = [
      ['Tokens', totals.totalTokens.toLocaleString('en-US')],
      // Requests are summed only where a source counts them; local agent logs do not.
      ['Requests', totals.requests == null ? '—' : totals.requests.toLocaleString('en-US')],
      ['Cache reads', inputSide > 0 ? `${percent(totals.cacheReadTokens / inputSide)} of input tokens` : '—'],
      ['Window', `${meta.range.since} to ${meta.range.until}`],
      ['Updated', `<button type="button" class="copy-utc" title="Copy as UTC">${esc(generated.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</button>`, null, true],
      ['Prices', meta.priceSources.length ? meta.priceSources.map(priceSource).join(', ') : 'none', null, true],
      ['Tool', `${meta.tool} ${meta.version}`, 'https://github.com/morris-frank/aiusage'],
    ];
    $('provenance').innerHTML = `${sources}
<dl class="facts">${facts.map(([k, v, href, html]) => `<dt>${esc(k)}</dt><dd>${href ? `<a href="${esc(href)}">${esc(v)}</a>` : html ? v : esc(v)}</dd>`).join('')}</dl>`;
    fold();
    // The update time reads in the reader's zone; pressing it copies the UTC timestamp.
    const copy = $('provenance').querySelector('.copy-utc');
    copy.addEventListener('click', () => navigator.clipboard?.writeText(meta.generatedAt).then(() => {
      copy.title = 'Copied';
      setTimeout(() => { copy.title = 'Copy as UTC'; }, 2000);
    }));
    $('method').innerHTML = `<h3>Notices (${meta.notices.length})</h3>${notices}
<h3>Method and provenance</h3>${captionLines(report, rows, series, noun).map((line) => `<p>${esc(line)}</p>`).join('')}`;
  }

  // ---- Wiring ----------------------------------------------------------------------

  function render(report, url) {
    const rows = periodsOf(report);
    const { meta } = report;
    const { noun, partsOf } = seriesDimension(rows);
    const series = buildSeries(rows, partsOf, meta.costIncluded);

    $('report').hidden = false;
    const billed = addBilled(report, rows, series);
    const markChart = setupChart(report, rows, series, billed, billerSeries(report, series));
    const followTable = renderTable(report, rows, series);
    renderProvenance(report, rows, series, noun, url);
    document.querySelectorAll('.tm-groups').forEach((groups) => grain(groups.parentElement, groups, [...groups.children]));
    const model = estimateModel(report);
    if (!model) { $('estimates').hidden = true; return; }
    const estimates = buildEstimates(report, model);
    document.querySelectorAll('.estimate svg.grain-plot').forEach((svg) => grain(svg.parentElement, svg, [svg]));
    let painted = false;
    scrub([$('estimates'), $('chart'), $('table-scrub')], estimates.first, estimates.last, (at) => {
      if (painted) stirUp(0.25);
      painted = true;
      estimates.paint(at);
      const day = at < estimates.last ? estimates.days[at] : undefined;
      markChart(day);
      followTable(day);
    });
  }

  const url = new URLSearchParams(location.search).get('data') || DEFAULT_DATA;
  fetch(url, { cache: 'no-cache' })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((report) => {
      if (!report?.meta || !report.totals) throw new Error('not an aiusage report');
      render(report, url);
      $('status').hidden = true;
    })
    .catch((error) => {
      const status = $('status');
      status.classList.add('error');
      status.innerHTML = `Couldn't load the usage report (${esc(error.message)}). The data lives at <a href="${esc(url)}">${esc(url)}</a>.`;
      console.error(error);
    });
})();
