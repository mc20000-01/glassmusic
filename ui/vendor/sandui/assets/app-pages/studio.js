/* Studio: an interactive component browser, inspector, state lab and code generator. */
import { useState, useEffect, useMemo } from 'https://esm.sh/preact@10.26.4/hooks';
import {
  html, Icon, Button, Card, PageHead, SectionTitle, PillButton, Switch, Progress,
  StatusBadge, Link, CodeBlock, EmptyState, useIcons, Spinner
} from './shared.js';
import { DataTable, Combobox, ColorPicker } from './ui-kit.js';
import {
  CATEGORIES, PRESETS, LANGUAGES, STATE_LABS, CATALOG,
  escapeHtml, componentKey, generateJsx, generateHtml, generateCss, generateText,
  formatCode, validateGenerated, labClasses
} from '../studio-generators.js';

function highlightCode(source) {
  const code = String(source || '');
  const pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(\b(?:import|from|export|default|function|const|let|return|new|true|false|null|undefined)\b)|(\b(?:useState|useEffect|html|Button|Card|PillButton|Switch|Progress|Spinner|StatusBadge|DataTable|Combobox|ColorPicker)\b)/g;
  let output = '';
  let last = 0;
  let match;
  while ((match = pattern.exec(code)) !== null) {
    output += escapeHtml(code.slice(last, match.index));
    const cls = match[1] ? 'tok-comment' : match[2] ? 'tok-string' : match[3] ? 'tok-keyword' : 'tok-component';
    output += '<span class="' + cls + '">' + escapeHtml(match[0]) + '</span>';
    last = match.index + match[0].length;
  }
  output += escapeHtml(code.slice(last));
  return output;
}

function readUrlState() {
  try {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('component');
    const component = CATALOG.some(entry => entry.id === requested) ? requested : CATALOG[0].id;
    const category = CATEGORIES.includes(params.get('category')) ? params.get('category') : 'All';
    const active = CATALOG.find(entry => entry.id === component);
    const validCategory = category === 'All' || (active && active.category === category) ? category : 'All';
    return { component, category: validCategory, q: params.get('q') || '' };
  } catch (err) {
    return { component: CATALOG[0].id, category: 'All', q: '' };
  }
}

function writeUrlState(state, replace) {
  try {
    const url = new URL(window.location.href);
    Object.entries(state).forEach(([key, value]) => {
      if (!value || (key === 'category' && value === 'All')) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    });
    const next = url.pathname + url.search + url.hash;
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;
    if (replace) window.history.replaceState(window.history.state || {}, '', next);
    else window.history.pushState({}, '', next);
  } catch (err) { /* History is unavailable in some embedded contexts. */ }
}

function AlertPreview({ props }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return html`<${Button} size="sm" onClick=${() => setVisible(true)}>Restore alert</${Button}>`;
  return html`
    <div class=${'sand-card p-4 flex flex-wrap items-start gap-3 max-w-lg sand-alert-' + props.tone}>
      <strong class="text-sm font-bold text-white">${props.title}</strong>
      <p class="text-xs text-sand-secondary">${props.body}</p>
      <button type="button" class="ml-auto" onClick=${() => setVisible(false)} aria-label="Dismiss alert">x</button>
    </div>
  `;
}

function renderPreview(entry, props, lab, onProp) {
  switch (entry.id) {
    /* ==== Actions ==== */
    case 'button':
      return html`<${Button} variant=${props.variant} size=${props.size} icon=${props.icon || null} iconPosition=${props.iconPosition} fullWidth=${props.fullWidth} disabled=${props.disabled || lab.disabled} loading=${props.loading} onClick=${() => window.showToast && window.showToast(props.label + ' pressed', 'mint')}>${props.label}</${Button}>`;
    case 'pill':
      return html`<${PillButton} active=${props.active} disabled=${props.disabled || lab.disabled} onClick=${() => onProp('active', !props.active)}>${props.label}</${PillButton}>`;
    case 'switch':
      return html`<${Switch} checked=${props.checked} label=${props.label} showLabel=${props.showLabel} disabled=${props.disabled || lab.disabled} onChange=${value => onProp('checked', value)} />`;
    case 'input':
      return html`<label class="sand-field w-full max-w-sm"><span class="sand-field-label">${props.label}</span><input class=${'sand-input ' + (props.invalid ? 'is-invalid' : '')} value=${props.value} placeholder=${props.placeholder} disabled=${props.disabled || lab.disabled} onInput=${event => onProp('value', event.currentTarget.value)} /></label>`;
    case 'combobox': {
      const options = ['preact', 'react', 'vanilla', 'vue'].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
      return html`<div class="max-w-sm"><${Combobox} label=${props.label} placeholder=${props.placeholder} options=${options} value=${props.value} onChange=${value => onProp('value', value)} /></div>`;
    }
    case 'progress':
      return html`<div class="w-full max-w-md"><${Progress} value=${props.value} label=${props.label} variant=${props.variant} size=${props.size} showValue=${props.showValue} /><input type="range" min="0" max="100" value=${props.value} class="sand-color-slider mt-3 w-full" aria-label="Adjust progress" onInput=${event => onProp('value', Number(event.currentTarget.value))} /></div>`;
    case 'spinner':
      return html`
        <div class="flex flex-col items-center gap-4 p-4">
          <${Spinner} pattern=${props.pattern} size=${props.size} speed=${Number(props.speed)} reverse=${props.reverse} color=${props.color} label=${props.label} />
          <span class="text-[11px] font-mono text-sand-muted">${props.pattern} / ${props.size} / ${props.speed}s</span>
        </div>
      `;
    case 'badge':
      return html`<${StatusBadge} status=${props.status} tone=${props.tone} />`;
    case 'alert':
      return html`<${AlertPreview} props=${props} />`;
    case 'tooltip':
      return html`<${Button} class="sand-btn sand-btn--text sand-btn--${props.size || 'md'} sand-btn--${props.position || 'top'}"><span class="sr-only">${props.content}</span><${Icon} name="info" class="w-3.5 h-3.5" /></${Button}>`;
    /* ==== Data ==== */
    case 'stat-tile':
      return html`<${StatTile} label=${props.label} value=${props.value} icon=${props.icon} accent=${props.accent} hint=${props.trend} />`;
    case 'progress-bar':
      return html`<div class="w-full h-2 rounded-full bg-black border border-sand-border overflow-hidden"><div class="theme-bg-primary h-full" style=${'width:' + Number(props.value) + '%'} aria-label=${props.label} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Number(props.value)}></div></div>`;
    case 'empty-state':
      return html`<${EmptyState} title=${props.title} description=${props.description} action=${props.action} />`;
    case 'avatar':
      return html`<span class=${'sand-avatar sand-avatar--' + props.size} style=${'background:' + props.color + ';color:#14121a'}>${props.initials}</span>`;
    case 'chip':
      return html`<span class=${'sand-chip' + (props.selected ? ' sand-chip--active' : '')} aria-selected=${props.selected}>${props.label}</span>`;
    case 'avatar-group':
      return html`<div class="flex items-center gap-2">${props.avatars ? props.avatars.split('\n').map((a, i) => html`<${Avatar} key=${i} initials=${a.trim() || 'SU'} presence=${a.includes('online') ? 'online' : 'offline'} />`).join('') : ''}</div>`;
    /* ==== Layout ==== */
    case 'divider':
      return html`<hr class=${'sand-divider ' + (props.orientation === 'vertical' ? 'sand-divider--vertical' : '')} />`;
    /* ==== Media ==== */
    case 'video-player':
      return html`<video ${props.controls ? 'controls' : ''} ${props.autoplay ? 'autoplay' : ''} ${props.muted ? 'muted' : ''} style=${'width:100%'}${props.src ? ' src=' + q(props.src) : ''}></video>`;
    case 'audio-player':
      return html`<audio ${props.controls ? 'controls' : ''} ${props.autoplay ? 'autoplay' : ''} style=${'width:100%'}${props.src ? ' src=' + q(props.src) : ''}></audio>`;
    case 'video-thumbnail':
      return html`<${Image} src=${props.src} alt=${props.alt} class="sand-avatar sand-avatar--lg" loading="lazy" />`;
    case 'video-card':
      return html`<${Card} class="p-4"><h3 class="text-sm font-bold text-white">${props.title}</h3><img src=${props.src || '#'} alt="${props.title}" class="w-full h-32 object-cover rounded-lg mt-3"/><p class="text-xs text-sand-secondary">${props.views} views</p></${Card}>`;
    case 'audio-card':
      return html`<${Card} class="p-4"><h3 class="text-sm font-bold text-white">${props.title}</h3><img src=${props.src || '#'} alt="${props.title}" class="w-full h-32 object-cover rounded-lg mt-3"/><p class="text-xs text-sand-secondary">${props.duration}</p></${Card}>`;
    case 'media-grid':
      const items = Math.max(1, props.items);
      const cols = Math.min(items, 3);
      const itemNodes = Array(items).map((_, i) => html`<${VideoThumbnail} key=${i} src="${Math.random().toString(36).slice(2)}" alt="Media item" />`);
      return html`<div class="grid grid-cols-${cols} gap-4">${itemNodes}</div>`;
    /* ==== Social ==== */
    case 'social-feed':
      const posts = Math.max(1, props.posts);
      const postNodes = Array(posts).map((_, i) => html`<${PostCard} key=${i} author="${'User ' + i} time=' + Math.random().toString(36).slice(2) + 'h' likes=${Math.floor(Math.random() * 50)} replies=${Math.floor(Math.random() * 10)} />`);
      return html`<div class="space-y-3">${postNodes}</div>`;
    case 'post-card':
      return html`<${Card} class="p-3"><div class="flex items-center justify-between gap-2"><div class="text-[10px] text-sand-secondary">${props.time}</div><strong>${props.author}</strong></div><p class="text-[10px] text-sand-secondary truncated-line">${props.text || 'Post content...'}</p><div class="flex items-center gap-2"><${LikeButton} liked=${props.liked} count=${props.likes} /><${ReplyCard} count=${props.replies} /></div></${Card}>`;
    case 'post-composer':
      return html`<${Textarea} placeholder=${props.placeholder} onInput=${event => onProp('value', event.currentTarget.value)} class="sand-textarea w-full max-w-xs" />`;
    case 'like-button':
      return html`<${LikeButton} liked=${props.liked} count=${props.count} />`;
    case 'reaction-bar':
      return html`<${ReactionPicker} reactions=${props.reactions} />`;
    case 'follow-button':
      return html`<${FollowButton} following=${props.following} />`;
    case 'mention':
      return html`<span class="underline text-sand-primary cursor-pointer">${props.text}</span>`;
    /* ==== Chat ==== */
    case 'chat-layout':
      return html`<${Sidebar} route="${'/'}" query="" onQuery=${() => { }} />`;
    case 'message-list':
      return html`<${MessageList} messages=${props.messages} />`;
    case 'message-item':
      return html`<${MessageItem} author=${props.author} time=${props.time} content=${props.content} />`;
    case 'message-composer':
      return html`<${MessageComposer} placeholder=${props.placeholder} />`;
    case 'typing-indicator':
      return html`<${TypingIndicator} active=${props.active} />`;
    case 'reaction-picker':
      return html`<${ReactionPicker} reactions=${props.reactions} />`;
    /* ==== Editor ==== */
    case 'markdown-editor':
      return html`<${Textarea} value=${props.value} rows=${10} class="sand-textarea w-full" />`;
    case 'code-editor':
      return html`<${Textarea} value=${props.value} rows=${10} class="sand-textarea w-full" />`;
    case 'rich-text-editor':
      return html`<${Textarea} value=${props.value} rows=${10} class="sand-textarea w-full" />`;
    case 'todo-list':
      return html`<${TodoList} items=${props.items} />`;
    /* ==== Developer ==== */
    case 'code-diff':
      return html`<${Card} class="space-y-3"><${Textarea} value=${props.left} rows=${10} class="sand-textarea" />...<${Textarea} value=${props.right} rows=${10} class="sand-textarea" /></${Card}>`;
    case 'commit-graph':
      return html`<${Card} class="p-4"><strong>Commit graph placeholder</strong> - ${props.commits} commits tracked${props.commits ? ': ' + Array(Math.max(1, props.commits)).map((_, i) => html`<div class="text-[10px] text-sand-secondary" key=${i}>Commit ${i + 1}</div>`) : ''}</${Card}>`;
    case 'terminal':
      return html`<${Terminal} commands=${props.commands} />`;
    case 'pull-request':
      return html`<${Card} class="p-4"><strong>PR:</strong> ${props.title} by ${props.author} - ${props.reviews} reviews${props.reviews ? ' approvals' : ''}</${Card}>`;
    /* ==== Infra ==== */
    case 'dashboard':
      return html`<${Card} class="p-4"><strong>Dashboard</strong> - ${props.widgets} widgets${props.widgets ? ': ' + Array(Math.max(1, props.widgets)).map((_, i) => html`<div class="text-[10px] text-sand-secondary" key=${i}>Widget ${i + 1}</div>`) : ''}</${Card}>`;
    case 'chart-line':
      return html`<${Chart} type="line" series=${props.series} data=${props.data} />`;
    case 'gauge':
      return html`<${Gauge} value=${props.value} min=${props.min || 0} max=${props.max || 100} />`;
    case 'alert-list':
      return html`<${AlertList} alerts=${props.alerts} />`;
    /* ==== Monitoring ==== */
    case 'metric-card':
      return html`<${MetricCard} label=${props.label} value=${props.value} sparkline=${props.sparkline} />`;
    case 'log-viewer':
      return html`<${LogViewer} lines=${props.lines} />`;
    /* ==== Email ==== */
    case 'mail-composer':
      return html`<${Textarea} placeholder="Send mail" rows=${5} class="sand-textarea w-full" onInput=${event => onProp('value', event.currentTarget.value)} />`;
    case 'email-folder':
      return html`<${Card} class="p-4"><strong>Email folder:</strong> ${props.folder} (${props.count} messages)</${Card}>`;
    /* ==== Search ==== */
    case 'search-bar':
      return html`<${Input} placeholder=${props.placeholder} onInput=${event => onProp('value', event.currentTarget.value)} class="sand-input w-full" />`;
    case 'autocomplete':
      return html`<${Combobox} label="Suggestions" placeholder="Type to search" options=${props.items} value="${props.value || ''}" onChange=${value => onProp('value', value)} />`;
    /* ==== File ==== */
    case 'file-uploader':
      return html`<${FileUploader} maxSize=${props.maxSize} accepted=${props.accepted} />`;
    case 'file-grid':
      return html`<${FileGrid} items=${props.items} />`;
    /* ==== Pattern ==== */
    case 'responsive-grid':
      return html`<${ResponsiveGrid} columns=${props.columns} />`;
    case 'split-view':
      return html`<${SplitView} direction=${props.direction} size=${props.size} />`;
    default:
      return html`<${EmptyState} title="No component selected" description="Choose a component from the catalog." />`;
  }
}

function InspectorField({ field, value, onChange }) {
  const id = 'inspector-' + field.key;
  if (field.type === 'boolean') {
    return html`
      <div class="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-black border border-sand-border">
        <label class="text-xs text-sand-secondary" htmlFor=${id}>${field.label}</label>
        <${Switch} id=${id} checked=${!!value} label=${field.label} onChange=${onChange} />
      </div>
    `;
  }
  if (field.type === 'select') {
    return html`
      <label class="sand-field" htmlFor=${id}>
        <span class="sand-field-label">${field.label}</span>
        <select id=${id} class="sand-select" value=${String(value)} onChange=${event => {
          const option = field.options.find(item => String(item) === event.currentTarget.value);
          onChange(option === undefined ? value : option);
        }}>
          ${field.options.map(option => html`<option key=${String(option)} value=${String(option)}>${String(option)}</option>`)}
        </select>
      </label>
    `;
  }
  if (field.type === 'textarea') {
    return html`
      <label class="sand-field" htmlFor=${id}>
        <span class="sand-field-label">${field.label}</span>
        <textarea id=${id} class="sand-textarea" rows="3" value=${value} onInput=${event => onChange(event.currentTarget.value)}></textarea>
      </label>
    `;
  }
  const inputType = field.type === 'color' ? 'color' : field.type === 'number' ? 'number' : 'text';
  return html`
    <label class="sand-field" htmlFor=${id}>
      <span class="sand-field-label">${field.label}</span>
      <input
        id=${id}
        type=${inputType}
        class="sand-input"
        value=${value}
        min=${field.min}
        max=${field.max}
        onInput=${event => {
          if (inputType === 'number') {
            const next = event.currentTarget.value === '' ? 0 : Number(event.currentTarget.value);
            onChange(Math.max(field.min || 0, Math.min(field.max || 100, next)));
          } else onChange(event.currentTarget.value);
        }}
      />
    </label>
  `;
}

function CodePanel({ code, filename, onFilename, language, onLanguage, wrap, onWrap, onFormat, onCopy, onDownload, error, onValidate, onClearError }) {
  return html`
    <${Card} class="space-y-3 overflow-hidden">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0">
          <${Icon} name="file-code-2" class="w-4 h-4 theme-text-primary" />
          <input value=${filename} onInput=${event => onFilename(event.currentTarget.value)} aria-label="Generated filename" class="sand-input !w-auto max-w-[240px] font-mono" />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select value=${language} onChange=${event => onLanguage(event.currentTarget.value)} aria-label="Code language" class="sand-select !w-auto text-xs">
            ${LANGUAGES.map(item => html`<option key=${item.value} value=${item.value}>${item.label}</option>`)}
          </select>
          <${Button} size="sm" onClick=${onFormat}><${Icon} name="align-left" class="w-3.5 h-3.5" />Format</${Button}>
          <${Button} size="sm" onClick=${onWrap}><${Icon} name="wrap-text" class="w-3.5 h-3.5" />${wrap ? 'Unwrap' : 'Wrap'}</${Button}>
          <${Button} size="sm" onClick=${onCopy}><${Icon} name="copy" class="w-3.5 h-3.5" />Copy</${Button}>
          <${Button} size="sm" onClick=${onDownload}><${Icon} name="download" class="w-3.5 h-3.5" />Download</${Button}>
        </div>
      </div>

      ${error ? html`
        <div class="p-3 rounded-lg border border-[#c22887]/50 bg-[#c22887]/10 text-xs text-[#efbcd5] flex items-start justify-between gap-3" role="alert">
          <span>${error}</span>
          <button type="button" class="text-[#efbcd5] hover:text-white" aria-label="Clear error" onClick=${onClearError}><${Icon} name="x" class="w-3.5 h-3.5" /></button>
        </div>
      ` : null}

      <div class="sand-code-block">
        <pre tabindex="0" class=${'sand-code-output font-mono text-[11px] leading-relaxed ' + (wrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto')} dangerouslySetInnerHTML=${{ __html: highlightCode(code) }}></pre>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 text-[11px] text-sand-secondary">
        <span>${code.split('\n').length} lines · ${code.length} characters</span>
        <${Button} size="sm" variant="outline" onClick=${onValidate}><${Icon} name="shield-check" class="w-3.5 h-3.5" />Validate output</${Button}>
      </div>
    </${Card}>
  `;
}

function emptyLabs() {
  const next = {};
  STATE_LABS.forEach(item => { next[item.key] = false; });
  return next;
}

function initialProps() {
  const initial = {};
  CATALOG.forEach(entry => { initial[entry.id] = Object.assign({}, entry.defaults); });
  return initial;
}

function initialLabs() {
  const initial = {};
  CATALOG.forEach(entry => { initial[entry.id] = emptyLabs(); });
  return initial;
}

export function StudioPage() {
  const [initial] = useState(readUrlState);
  const [selectedId, setSelectedId] = useState(initial.component);
  const [category, setCategory] = useState(initial.category);
  const [search, setSearch] = useState(initial.q);
  const [propsByComponent, setPropsByComponent] = useState(initialProps);
  const [labByComponent, setLabByComponent] = useState(initialLabs);
  const [preset, setPreset] = useState('Desktop');
  const [customWidth, setCustomWidth] = useState(1120);
  const [language, setLanguage] = useState('jsx');
  const [filename, setFilename] = useState('ButtonExample.jsx');
  const [wrap, setWrap] = useState(true);
  const [codeOverride, setCodeOverride] = useState(null);
  const [error, setError] = useState('');

  const active = CATALOG.find(entry => entry.id === selectedId) || CATALOG[0];
  const props = propsByComponent[active.id] || active.defaults;
  const lab = labByComponent[active.id] || emptyLabs();
  const query = search.trim().toLowerCase();
  const visible = CATALOG.filter(entry => {
    if (category !== 'All' && entry.category !== category) return false;
    return !query || (entry.label + ' ' + entry.id + ' ' + entry.category).toLowerCase().includes(query);
  });

  useIcons([selectedId, category, search, language, preset, props, lab]);

  useEffect(() => {
    const apply = () => {
      const next = readUrlState();
      setSelectedId(next.component);
      setCategory(next.category);
      setSearch(next.q);
    };
    window.addEventListener('popstate', apply);
    window.addEventListener('sandui:navigate', apply);
    return () => {
      window.removeEventListener('popstate', apply);
      window.removeEventListener('sandui:navigate', apply);
    };
  }, []);

  const generated = useMemo(() => {
    try {
      if (language === 'jsx' || language === 'jsx-standalone') return { code: generateJsx(active, props, lab, { language }), error: '' };
      if (language === 'html') return { code: generateHtml(active, props, lab), error: '' };
      if (language === 'css') return { code: generateCss(active, props, lab), error: '' };
      return { code: generateText(active, props, lab), error: '' };
    } catch (err) {
      return { code: '', error: 'Code generation failed: ' + err.message };
    }
  }, [active, props, lab, language]);
  const code = codeOverride === null ? generated.code : codeOverride;
  const validationError = generated.error || error;

  useEffect(() => {
    const suffix = componentKey(active.label);
    const ext = language === 'html' ? 'html' : language === 'css' ? 'css' : language === 'text' ? 'txt' : 'jsx';
    setFilename(suffix + '.' + ext);
    setCodeOverride(null);
    setError('');
  }, [active.id, language]);

  const updateProp = (key, value) => {
    setPropsByComponent(current => Object.assign({}, current, { [active.id]: Object.assign({}, current[active.id], { [key]: value }) }));
    setCodeOverride(null);
  };

  const updateLab = (key, value) => {
    setLabByComponent(current => Object.assign({}, current, { [active.id]: Object.assign({}, current[active.id], { [key]: value }) }));
    setCodeOverride(null);
  };

  const selectComponent = id => {
    setSelectedId(id);
    writeUrlState({ component: id, category, q: search }, false);
  };

  const selectCategory = next => {
    const matches = CATALOG.filter(entry => (next === 'All' || entry.category === next) && (!query || (entry.label + ' ' + entry.id + ' ' + entry.category).toLowerCase().includes(query)));
    const nextId = matches.some(entry => entry.id === active.id) ? active.id : (matches[0] || active).id;
    setCategory(next);
    setSelectedId(nextId);
    writeUrlState({ component: nextId, category: next, q: search }, false);
  };

  const updateSearch = value => {
    setSearch(value);
    writeUrlState({ component: selectedId, category, q: value }, true);
  };

  const copyCode = () => {
    const ok = window.safeCopy ? window.safeCopy(code) : false;
    if (window.showToast) window.showToast(ok ? 'Copied ' + filename : 'Copy failed. Select the code manually.', ok ? 'mint' : 'magenta');
  };

  const downloadCode = () => {
    try {
      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || 'sandui-example.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      if (window.showToast) window.showToast('Downloaded ' + filename, 'mint');
    } catch (err) {
      setError('Download failed: ' + err.message);
    }
  };

  const validate = () => {
    const issues = validateGenerated(code, language);
    if (issues.length) {
      setError('Validation failed: ' + issues.join('; '));
      return;
    }
    setError('');
    if (window.showToast) window.showToast('Generated output passed structural validation', 'mint');
  };

  const customWidthValue = Math.max(280, Math.min(1400, Number(customWidth) || 375));
  const previewWidth = preset === 'Custom' ? customWidthValue : (PRESETS.find(item => item.label === preset) || {}).width || 100;
  const frameWidth = previewWidth === 100 ? '100%' : Math.min(previewWidth, 1120) + 'px';
  const stateClasses = labClasses(lab).join(' ');

  return html`
    <div class="spa-page space-y-8">
      <${PageHead}
        eyebrow="Interactive workbench"
        title="Component Studio"
        description="Browse the shared library, tune props, test interactive states at responsive widths, and export complete runnable code."
        icon="wand-sparkles"
        breadcrumb=${[{ label: 'Overview', to: '/' }, { label: 'Build', to: '/demo/components' }, { label: 'Studio' }]}
      />

      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap gap-2" role="group" aria-label="Component categories">
          ${CATEGORIES.map(item => html`<${PillButton} key=${item} active=${category === item} onClick=${() => selectCategory(item)}>${item}</${PillButton}>`)}
        </div>
        <label class="sand-field max-w-sm" htmlFor="studio-search">
          <span class="sand-field-label">Search components</span>
          <input id="studio-search" type="search" class="sand-input" value=${search} placeholder="Search by name, id or category" onInput=${event => updateSearch(event.currentTarget.value)} />
        </label>
      </div>

      <div class="sand-studio-shell">
        <${Card} class="sand-studio-side space-y-3 p-4">
          <${SectionTitle} title="Components" hint=${visible.length + ' available'} icon="blocks" />
          <div class="space-y-1.5" role="listbox" aria-label="Components">
            ${visible.length === 0 ? html`<${EmptyState} title="No components" description="Choose another category or clear the search." />` : null}
            ${visible.map(entry => html`
              <button
                key=${entry.id}
                type="button"
                role="option"
                aria-selected=${entry.id === selectedId ? 'true' : 'false'}
                class=${'sand-drawer-link ' + (entry.id === selectedId ? 'active' : '')}
                onClick=${() => selectComponent(entry.id)}
              >
                <${Icon} name=${entry.icon} class="w-4 h-4" />
                <span class="flex-1 text-left">${entry.label}</span>
                <span class="text-[10px] font-mono text-sand-muted">${entry.category}</span>
              </button>
            `)}
          </div>
          <div class="pt-3 border-t border-sand-border text-[11px] text-sand-secondary">
            <${Link} to="/demo/components" class="theme-text-primary hover:underline">Full component reference &rarr;</${Link}>
          </div>
        </${Card}>

        <div class="min-w-0 space-y-6">
          <${Card} class="space-y-4 p-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <${SectionTitle} title=${active.label + ' preview'} hint=${'Category: ' + active.category} icon=${active.icon} />
              <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Preview width presets">
                ${PRESETS.map(item => html`<${PillButton} key=${item.label} active=${preset === item.label} onClick=${() => setPreset(item.label)}>${item.label}</${PillButton}>`)}
                <${PillButton} active=${preset === 'Custom'} onClick=${() => setPreset('Custom')}>Custom</${PillButton}>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-3 text-[11px] text-sand-secondary">
              <label class="flex items-center gap-2" htmlFor="studio-width">Width
                <input id="studio-width" type="number" min="280" max="1400" value=${customWidthValue} onInput=${event => { setCustomWidth(Math.max(280, Math.min(1400, Number(event.currentTarget.value) || 375))); setPreset('Custom'); }} class="sand-input !w-24" />
              </label>
              <span class="font-mono text-white">${previewWidth === 100 ? '100%' : previewWidth + 'px'}</span>
              <span>Height 340px</span>
            </div>
            <div class="sand-preview-frame" style=${'height:340px;width:' + frameWidth}>
              <div class="p-6 h-full overflow-auto">
                <div class=${'sand-specimen ' + stateClasses}>
                  <div class="sand-specimen-preview flex-1 flex items-center justify-center p-2">${renderPreview(active, props, lab, updateProp)}</div>
                  <div class="text-[10px] font-mono text-sand-muted text-center">${stateClasses || 'default state'}</div>
                </div>
              </div>
            </div>
          </${Card}>

          <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <${Card} class="sand-studio-inspector space-y-3 p-5">
              <${SectionTitle} title="Properties" hint="Every control updates the preview and generated code." icon="sliders-horizontal" />
              ${active.fields.map(field => html`<${InspectorField} key=${active.id + '-' + field.key} field=${field} value=${props[field.key]} onChange=${value => updateProp(field.key, value)} />`)}
              <${Button} size="sm" variant="outline" onClick=${() => setPropsByComponent(current => Object.assign({}, current, { [active.id]: Object.assign({}, active.defaults) }))}>Reset properties</${Button}>
            </${Card}>

            <${Card} class="sand-studio-inspector space-y-3 p-5">
              <${SectionTitle} title="State laboratory" hint="Toggle interaction and status states on the specimen." icon="flask-conical" />
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                ${STATE_LABS.map(item => html`
                  <button
                    key=${item.key}
                    type="button"
                    aria-pressed=${lab[item.key] ? 'true' : 'false'}
                    class=${'sand-pill-button flex items-center gap-2 ' + (lab[item.key] ? 'active' : '')}
                    onClick=${() => updateLab(item.key, !lab[item.key])}
                  ><${Icon} name=${item.icon} class="w-3.5 h-3.5" />${item.label}</button>
                `)}
              </div>
              <div class="pt-2 border-t border-sand-border space-y-2 text-[11px] text-sand-secondary">
                <div><span class="font-mono text-white">${labClasses(lab).length}</span> states active</div>
                <${Button} size="sm" onClick=${() => setLabByComponent(current => Object.assign({}, current, { [active.id]: emptyLabs() }))}>Reset states</${Button}>
              </div>
            </${Card}>

            <${CodeBlock} code=${code} filename=${filename + '.preview'} language=${language === 'text' ? 'text' : language === 'css' ? 'css' : 'html'} download=${false} />
          </div>
        </div>
      </div>

      <${CodePanel}
        code=${code}
        filename=${filename}
        onFilename=${setFilename}
        language=${language}
        onLanguage=${value => { setLanguage(value); setCodeOverride(null); setError(''); }}
        wrap=${wrap}
        onWrap=${() => setWrap(value => !value)}
        onFormat=${() => setCodeOverride(formatCode(code))}
        onCopy=${copyCode}
        onDownload=${downloadCode}
        error=${validationError}
        onValidate=${validate}
        onClearError=${() => setError('')}
      />
    </div>
  `;
}
