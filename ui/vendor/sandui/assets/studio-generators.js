/* Pure, dependency-free generators used by Component Studio.
   Kept separate from the Preact page so every generated snippet can be parsed
   by Node in tests without importing browser modules. */

export const CATEGORIES = [
  'All', 'Actions', 'Forms', 'Feedback', 'Data', 'Layout', 'Media',
  'Social', 'Chat', 'Editor', 'Developer', 'Infra', 'Monitoring',
  'Email', 'Search', 'File', 'Pattern'
];

export const PRESETS = [
  { label: 'Mobile', width: 375 },
  { label: 'Tablet', width: 768 },
  { label: 'Desktop', width: 1120 },
  { label: 'Full', width: 100 }
];

export const LANGUAGES = [
  { value: 'jsx', label: 'Preact / HTM (project)' },
  { value: 'jsx-standalone', label: 'Preact / HTM (standalone)' },
  { value: 'html', label: 'Legacy HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'text', label: 'Plain text' }
];

export const STATE_LABS = [
  { key: 'hover', label: 'Hover', icon: 'mouse-pointer-2' },
  { key: 'focus', label: 'Focus', icon: 'focus' },
  { key: 'active', label: 'Active', icon: 'hand' },
  { key: 'selected', label: 'Selected', icon: 'check-check' },
  { key: 'disabled', label: 'Disabled', icon: 'ban' },
  { key: 'loading', label: 'Loading', icon: 'loader-circle' },
  { key: 'success', label: 'Success', icon: 'circle-check' },
  { key: 'warning', label: 'Warning', icon: 'triangle-alert' },
  { key: 'error', label: 'Error', icon: 'circle-x' }
];

const SPINNER_PATTERNS = ['ring', 'orbit', 'comet', 'dots', 'bars', 'wave', 'grid', 'pulse', 'spiral', 'flip'];

export const CATALOG = [
  /* ==== Actions ==== */
  {
    id: 'button', label: 'Button', category: 'Actions', icon: 'mouse-pointer-click',
    defaults: { label: 'Continue', variant: 'primary', size: 'md', icon: 'arrow-right', iconPosition: 'left', fullWidth: false, disabled: false, loading: false },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'variant', label: 'Variant', type: 'select', options: ['primary', 'secondary', 'outline', 'ghost', 'danger', 'success'] },
      { key: 'size', label: 'Size', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
      { key: 'icon', label: 'Icon', type: 'text' },
      { key: 'iconPosition', label: 'Icon position', type: 'select', options: ['left', 'right'] },
      { key: 'fullWidth', label: 'Full width', type: 'boolean' },
      { key: 'disabled', label: 'Disabled', type: 'boolean' },
      { key: 'loading', label: 'Loading', type: 'boolean' }
    ]
  },
  {
    id: 'pill', label: 'Pill button', category: 'Actions', icon: 'circle-dot',
    defaults: { label: 'Selected view', active: true, disabled: false },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'active', label: 'Active', type: 'boolean' },
      { key: 'disabled', label: 'Disabled', type: 'boolean' }
    ]
  },
  {
    id: 'badge', label: 'Status badge', category: 'Actions', icon: 'badge-check',
    defaults: { status: 'implemented', tone: 'primary' },
    fields: [
      { key: 'status', label: 'Status', type: 'select', options: ['submitted', 'demo', 'implemented', 'draft'] },
      { key: 'tone', label: 'Tone', type: 'select', options: ['neutral', 'primary', 'success', 'warning', 'error', 'info'] }
    ]
  },
  {
    id: 'tooltip', label: 'Tooltip', category: 'Actions', icon: 'help-circle',
    defaults: { content: 'More information', position: 'top' },
    fields: [
      { key: 'content', label: 'Content', type: 'text' },
      { key: 'position', label: 'Position', type: 'select', options: ['top', 'bottom', 'left', 'right'] }
    ]
  },

  /* ==== Forms ==== */
  {
    id: 'input', label: 'Text field', category: 'Forms', icon: 'text-cursor-input',
    defaults: { label: 'Display name', value: 'sand UI', placeholder: 'Enter a name', invalid: false, disabled: false },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Initial value', type: 'text' },
      { key: 'placeholder', label: 'Placeholder', type: 'text' },
      { key: 'invalid', label: 'Invalid', type: 'boolean' },
      { key: 'disabled', label: 'Disabled', type: 'boolean' }
    ]
  },
  {
    id: 'textarea', label: 'Text area', category: 'Forms', icon: 'text-cursor-input',
    defaults: { label: 'Notes', value: '', rows: 3, invalid: false, disabled: false },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Initial value', type: 'textarea' },
      { key: 'rows', label: 'Rows', type: 'number', min: 1, max: 20 },
      { key: 'invalid', label: 'Invalid', type: 'boolean' },
      { key: 'disabled', label: 'Disabled', type: 'boolean' }
    ]
  },
  {
    id: 'select', label: 'Select', category: 'Forms', icon: 'grid',
    defaults: { label: 'Choose', value: 'option-1', options: ['option-1', 'option-2', 'option-3'] },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Initial value', type: 'select', options: ['option-1', 'option-2', 'option-3'] },
      { key: 'options', label: 'Options', type: 'multitext', options: ['option-1', 'option-2', 'option-3', 'option-4', 'option-5'] }
    ]
  },
  {
    id: 'checkbox', label: 'Checkbox', category: 'Forms', icon: 'check',
    defaults: { label: 'Option', checked: false, disabled: false },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'checked', label: 'Checked', type: 'boolean' },
      { key: 'disabled', label: 'Disabled', type: 'boolean' }
    ]
  },
  {
    id: 'radio', label: 'Radio group', category: 'Forms', icon: 'dots-horizontal',
    defaults: { label: 'Choice', value: 'option-1', options: ['option-1', 'option-2', 'option-3'] },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Initial value', type: 'select', options: ['option-1', 'option-2', 'option-3'] },
      { key: 'options', label: 'Options', type: 'multitext', options: ['option-1', 'option-2', 'option-3', 'option-4', 'option-5'] }
    ]
  },
  {
    id: 'switch', label: 'Switch', category: 'Forms', icon: 'toggle-right',
    defaults: { label: 'Auto sync', checked: true, disabled: false, showLabel: true },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'checked', label: 'Checked', type: 'boolean' },
      { key: 'disabled', label: 'Disabled', type: 'boolean' },
      { key: 'showLabel', label: 'Show label', type: 'boolean' }
    ]
  },

  /* ==== Feedback ==== */
  {
    id: 'progress', label: 'Progress bar', category: 'Feedback', icon: 'chart-no-axes-column-increasing',
    defaults: { label: 'Build progress', value: 68, variant: 'primary', size: 'md', showValue: true },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Value', type: 'number', min: 0, max: 100 },
      { key: 'variant', label: 'Variant', type: 'select', options: ['primary', 'success', 'warning', 'error'] },
      { key: 'size', label: 'Size', type: 'select', options: ['sm', 'md', 'lg'] },
      { key: 'showValue', label: 'Show value', type: 'boolean' }
    ]
  },
  {
    id: 'spinner', label: 'Spinner', category: 'Feedback', icon: 'loader-circle',
    defaults: { label: 'Syncing', pattern: 'orbit', size: 'lg', speed: 1, reverse: false, color: '#efbcd5' },
    fields: [
      { key: 'label', label: 'Accessible label', type: 'text' },
      { key: 'pattern', label: 'Pattern', type: 'select', options: ['ring', 'orbit', 'comet', 'dots', 'bars', 'wave', 'grid', 'pulse', 'spiral', 'flip'] },
      { key: 'size', label: 'Size', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
      { key: 'speed', label: 'Speed', type: 'select', options: [0.55, 1, 1.8] },
      { key: 'reverse', label: 'Reverse', type: 'boolean' },
      { key: 'color', label: 'Accent', type: 'color' }
    ]
  },
  {
    id: 'alert', label: 'Alert', category: 'Feedback', icon: 'triangle-alert',
    defaults: { title: 'Theme saved', body: 'Your palette is now active across every page.', tone: 'success' },
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'body', label: 'Body', type: 'textarea' },
      { key: 'tone', label: 'Tone', type: 'select', options: ['success', 'warning', 'error', 'info'] }
    ]
  },
  {
    id: 'toast', label: 'Toast', category: 'Feedback', icon: 'alert-circle',
    defaults: { message: 'Action completed', accent: 'mint' },
    fields: [
      { key: 'message', label: 'Message', type: 'text' },
      { key: 'accent', label: 'Accent', type: 'select', options: ['mint', 'butter', 'lavender', 'sky'] }
    ]
  },

  /* ==== Data ==== */
  {
    id: 'stat-tile', label: 'Stat tile', category: 'Data', icon: 'grid-3x3',
    defaults: { label: 'Visitors', value: '1,234', icon: 'users', accent: 'petal', trend: '+12%' },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Value', type: 'text' },
      { key: 'icon', label: 'Icon', type: 'text' },
      { key: 'accent', label: 'Accent', type: 'select', options: ['petal', 'mint', 'sky', 'butter'] },
      { key: 'trend', label: 'Trend', type: 'text' }
    ]
  },
  {
    id: 'progress-bar', label: 'Inline progress', category: 'Data', icon: 'minimize-2',
    defaults: { value: 75, showValue: true },
    fields: [
      { key: 'value', label: 'Progress', type: 'number', min: 0, max: 100 },
      { key: 'showValue', label: 'Show value', type: 'boolean' }
    ]
  },
  {
    id: 'empty-state', label: 'Empty state', category: 'Data', icon: 'inbox',
    defaults: { title: 'No items', description: 'Nothing to show yet', action: null },
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'action', label: 'Action', type: 'text' }
    ]
  },
  {
    id: 'avatar', label: 'Avatar', category: 'Data', icon: 'user-round',
    defaults: { initials: 'SU', size: 'md', color: '#be97c6' },
    fields: [
      { key: 'initials', label: 'Initials', type: 'text' },
      { key: 'size', label: 'Size', type: 'select', options: ['sm', 'md', 'lg'] },
      { key: 'color', label: 'Accent', type: 'color' }
    ]
  },
  {
    id: 'chip', label: 'Chip', category: 'Data', icon: 'dot',
    defaults: { label: 'Petal', selected: false },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'selected', label: 'Selected', type: 'boolean' }
    ]
  },
  {
    id: 'avatar-group', label: 'Avatar group', category: 'Data', icon: 'users',
    defaults: { avatars: [{ initials: 'SU', presence: 'online' }] },
    fields: [
      { key: 'avatars', label: 'Avatars', type: 'textarea', rows: 3 }
    ]
  },

  /* ==== Layout ==== */
  {
    id: 'card', label: 'Card', category: 'Layout', icon: 'square-dashed',
    defaults: { title: 'Reusable surface', body: 'Cards share the same border, radius and spacing system.', variant: 'default', interactive: true },
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'body', label: 'Body', type: 'textarea' },
      { key: 'variant', label: 'Variant', type: 'select', options: ['default', 'elevated', 'outlined', 'transparent'] },
      { key: 'interactive', label: 'Interactive', type: 'boolean' }
    ]
  },
  {
    id: 'divider', label: 'Divider', category: 'Layout', icon: 'split-v',
    defaults: { orientation: 'horizontal' },
    fields: [
      { key: 'orientation', label: 'Orientation', type: 'select', options: ['horizontal', 'vertical'] }
    ]
  },
  {
    id: 'avatar-stack', label: 'Avatar stack', category: 'Layout', icon: 'users',
    defaults: { avatars: [{ initials: 'SU', presence: 'online' }] },
    fields: [
      { key: 'avatars', label: 'Avatars', type: 'textarea', rows: 3 }
    ]
  },

  /* ==== Media ==== */
  {
    id: 'video-player', label: 'Video player', category: 'Media', icon: 'video',
    defaults: { src: '', autoplay: false, muted: false, controls: true, poster: '' },
    fields: [
      { key: 'src', label: 'Source', type: 'url' },
      { key: 'autoplay', label: 'Autoplay', type: 'boolean' },
      { key: 'muted', label: 'Muted', type: 'boolean' },
      { key: 'controls', label: 'Controls', type: 'boolean' },
      { key: 'poster', label: 'Poster', type: 'url' }
    ]
  },
  {
    id: 'audio-player', label: 'Audio player', category: 'Media', icon: 'music',
    defaults: { src: '', autoplay: false, controls: true },
    fields: [
      { key: 'src', label: 'Source', type: 'url' },
      { key: 'autoplay', label: 'Autoplay', type: 'boolean' },
      { key: 'controls', label: 'Controls', type: 'boolean' }
    ]
  },
  {
    id: 'video-thumbnail', label: 'Video thumbnail', category: 'Media', icon: 'image',
    defaults: { src: '', alt: 'Video preview' },
    fields: [
      { key: 'src', label: 'Source', type: 'url' },
      { key: 'alt', label: 'Alt text', type: 'text' }
    ]
  },
  {
    id: 'video-card', label: 'Video card', category: 'Media', icon: 'square',
    defaults: { title: 'Video title', src: '', views: '1,234' },
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'src', label: 'Source', type: 'url' },
      { key: 'views', label: 'Views', type: 'text' }
    ]
  },
  {
    id: 'audio-card', label: 'Audio card', category: 'Media', icon: 'waveform',
    defaults: { title: 'Audio title', src: '', duration: '3:45' },
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'src', label: 'Source', type: 'url' },
      { key: 'duration', label: 'Duration', type: 'text' }
    ]
  },
  {
    id: 'media-grid', label: 'Media grid', category: 'Media', icon: 'grid',
    defaults: { items: 6 },
    fields: [
      { key: 'items', label: 'Item count', type: 'number', min: 1, max: 20 }
    ]
  },

  /* ==== Social ==== */
  {
    id: 'social-feed', label: 'Social feed', category: 'Social', icon: 'message-circle',
    defaults: { posts: 10, showActions: true },
    fields: [
      { key: 'posts', label: 'Post count', type: 'number', min: 1, max: 50 },
      { key: 'showActions', label: 'Show actions', type: 'boolean' }
    ]
  },
  {
    id: 'post-card', label: 'Post card', category: 'Social', icon: 'square',
    defaults: { author: 'User', time: '2h', likes: 15, replies: 3 },
    fields: [
      { key: 'author', label: 'Author', type: 'text' },
      { key: 'time', label: 'Time', type: 'text' },
      { key: 'likes', label: 'Likes', type: 'number' },
      { key: 'replies', label: 'Replies', type: 'number' }
    ]
  },
  {
    id: 'post-composer', label: 'Post composer', category: 'Social', icon: 'plus',
    defaults: { text: 'What do you think?' },
    fields: [
      { key: 'text', label: 'Text', type: 'textarea', rows: 3 }
    ]
  },
  {
    id: 'like-button', label: 'Like button', category: 'Social', icon: 'heart',
    defaults: { liked: true, count: 15 },
    fields: [
      { key: 'liked', label: 'Liked', type: 'boolean' },
      { key: 'count', label: 'Count', type: 'number' }
    ]
  },
  {
    id: 'reaction-bar', label: 'Reaction bar', category: 'Social', icon: 'emoji-smile',
    defaults: { reactions: 8 },
    fields: [
      { key: 'reactions', label: 'Reaction count', type: 'number' }
    ]
  },
  {
    id: 'follow-button', label: 'Follow button', category: 'Social', icon: 'user-plus',
    defaults: { following: true },
    fields: [
      { key: 'following', label: 'Following', type: 'boolean' }
    ]
  },
  {
    id: 'mention', label: 'Mention', category: 'Social', icon: 'at',
    defaults: { text: '@username' },
    fields: [
      { key: 'text', label: 'Mention', type: 'text' }
    ]
  },

  /* ==== Chat ==== */
  {
    id: 'chat-layout', label: 'Chat layout', category: 'Chat', icon: 'message-square',
    defaults: { sidebar: true },
    fields: [
      { key: 'sidebar', label: 'Show sidebar', type: 'boolean' }
    ]
  },
  {
    id: 'message-list', label: 'Message list', category: 'Chat', icon: 'message',
    defaults: { messages: 5 },
    fields: [
      { key: 'messages', label: 'Message count', type: 'number' }
    ]
  },
  {
    id: 'message-item', label: 'Message item', category: 'Chat', icon: 'message',
    defaults: { author: 'User', time: '2m', content: 'Hello' },
    fields: [
      { key: 'author', label: 'Author', type: 'text' },
      { key: 'time', label: 'Time', type: 'text' },
      { key: 'content', label: 'Content', type: 'textarea', rows: 1 }
    ]
  },
  {
    id: 'message-composer', label: 'Message composer', category: 'Chat', icon: 'plus',
    defaults: { placeholder: 'Type a message...' },
    fields: [
      { key: 'placeholder', label: 'Placeholder', type: 'text' }
    ]
  },
  {
    id: 'typing-indicator', label: 'Typing indicator', category: 'Chat', icon: 'loader-circle-small',
    defaults: { active: false },
    fields: [
      { key: 'active', label: 'Active', type: 'boolean' }
    ]
  },
  {
    id: 'reaction-picker', label: 'Reaction picker', category: 'Chat', icon: 'emoji-smile',
    defaults: { reactions: ['like', 'heart'] },
    fields: [
      { key: 'reactions', label: 'Reactions', type: 'multitext', options: ['like', 'heart', 'laugh', 'wow', 'sad', 'angry'] }
    ]
  },

  /* ==== Editor ==== */
  {
    id: 'markdown-editor', label: 'Markdown editor', category: 'Editor', icon: 'paragraph',
    defaults: { value: '# Hello\n\nThis is markdown', language: 'markdown' },
    fields: [
      { key: 'value', label: 'Value', type: 'textarea', rows: 10 }
    ]
  },
  {
    id: 'code-editor', label: 'Code editor', category: 'Editor', icon: 'code',
    defaults: { value: 'const x = 1;', language: 'javascript' },
    fields: [
      { key: 'value', label: 'Value', type: 'textarea', rows: 10 }
    ]
  },
  {
    id: 'rich-text-editor', label: 'Rich text editor', category: 'Editor', icon: 'text-cursor-input',
    defaults: { value: 'Bold text here', language: 'html' },
    fields: [
      { key: 'value', label: 'Value', type: 'textarea', rows: 10 }
    ]
  },
  {
    id: 'todo-list', label: 'Todo list', category: 'Editor', icon: 'checkbox',
    defaults: { items: ['Buy milk', 'Walk dog'] },
    fields: [
      { key: 'items', label: 'Items', type: 'textarea', rows: 5 }
    ]
  },

  /* ==== Developer ==== */
  {
    id: 'code-diff', label: 'Code diff', category: 'Developer', icon: 'diff',
    defaults: { left: 'function a() { return 1; }', right: 'function a() { return 2; }' },
    fields: [
      { key: 'left', label: 'Left side', type: 'textarea', rows: 10 },
      { key: 'right', label: 'Right side', type: 'textarea', rows: 10 }
    ]
  },
  {
    id: 'commit-graph', label: 'Commit graph', category: 'Developer', icon: 'git-branch',
    defaults: { commits: 12 },
    fields: [
      { key: 'commits', label: 'Commit count', type: 'number', min: 1, max: 100 }
    ]
  },
  {
    id: 'terminal', label: 'Terminal', category: 'Developer', icon: 'terminal',
    defaults: { commands: 3 },
    fields: [
      { key: 'commands', label: 'Command count', type: 'number', min: 1, max: 50 }
    ]
  },
  {
    id: 'pull-request', label: 'Pull request', category: 'Developer', icon: 'pull-request',
    defaults: { title: 'Fix bug', author: 'User', reviews: 2 },
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'author', label: 'Author', type: 'text' },
      { key: 'reviews', label: 'Reviews', type: 'number' }
    ]
  },

  /* ==== Infra ==== */
  {
    id: 'dashboard', label: 'Dashboard', category: 'Infra', icon: 'layout-dashboard',
    defaults: { widgets: 4 },
    fields: [
      { key: 'widgets', label: 'Widget count', type: 'number', min: 1, max: 12 }
    ]
  },
  {
    id: 'chart-line', label: 'Line chart', category: 'Infra', icon: 'chart-line',
    defaults: { series: 1, data: [1, 2, 3, 4, 5] },
    fields: [
      { key: 'series', label: 'Series count', type: 'number', min: 1, max: 5 },
      { key: 'data', label: 'Data points', type: 'textarea', rows: 3 }
    ]
  },
  {
    id: 'gauge', label: 'Gauge', category: 'Infra', icon: 'radar',
    defaults: { value: 68, min: 0, max: 100 },
    fields: [
      { key: 'value', label: 'Value', type: 'number', min: 0, max: 100 },
      { key: 'min', label: 'Minimum', type: 'number', min: 0, max: 50 },
      { key: 'max', label: 'Maximum', type: 'number', min: 50, max: 200 }
    ]
  },
  {
    id: 'alert-list', label: 'Alert list', category: 'Infra', icon: 'alert-circle',
    defaults: { alerts: 3 },
    fields: [
      { key: 'alerts', label: 'Alert count', type: 'number', min: 1, max: 50 }
    ]
  },

  /* ==== Monitoring ==== */
  {
    id: 'metric-card', label: 'Metric card', category: 'Monitoring', icon: 'trending-up',
    defaults: { label: 'Responses', value: '1,234', sparkline: [12, 15, 18, 22, 19] },
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'value', label: 'Value', type: 'text' },
      { key: 'sparkline', label: 'Sparkline', type: 'textarea', rows: 3 }
    ]
  },
  {
    id: 'log-viewer', label: 'Log viewer', category: 'Monitoring', icon: 'terminal',
    defaults: { lines: 20 },
    fields: [
      { key: 'lines', label: 'Lines', type: 'number', min: 1, max: 100 }
    ]
  },

  /* ==== Email ==== */
  {
    id: 'mail-composer', label: 'Mail composer', category: 'Email', icon: 'mail',
    defaults: { to: '', subject: '', body: '' },
    fields: [
      { key: 'to', label: 'To', type: 'text' },
      { key: 'subject', label: 'Subject', type: 'text' },
      { key: 'body', label: 'Body', type: 'textarea', rows: 5 }
    ]
  },
  {
    id: 'email-folder', label: 'Email folder', category: 'Email', icon: 'folder',
    defaults: { folder: 'inbox', count: 42 },
    fields: [
      { key: 'folder', label: 'Folder', type: 'select', options: ['inbox', 'sent', 'draft', 'archive', 'trash'] },
      { key: 'count', label: 'Message count', type: 'number' }
    ]
  },

  /* ==== Search ==== */
  {
    id: 'search-bar', label: 'Search bar', category: 'Search', icon: 'search',
    defaults: { placeholder: 'Search...', results: 0 },
    fields: [
      { key: 'placeholder', label: 'Placeholder', type: 'text' },
      { key: 'results', label: 'Result count', type: 'number' }
    ]
  },
  {
    id: 'autocomplete', label: 'Autocomplete', category: 'Search', icon: 'cursor-text',
    defaults: { items: ['option-1', 'option-2'] },
    fields: [
      { key: 'items', label: 'Suggestions', type: 'textarea', rows: 5 }
    ]
  },

  /* ==== File ==== */
  {
    id: 'file-uploader', label: 'File uploader', category: 'File', icon: 'upload',
    defaults: { maxSize: 10, accepted: ['image/*'] },
    fields: [
      { key: 'maxSize', label: 'Max size (MB)', type: 'number', min: 1, max: 100 },
      { key: 'accepted', label: 'Accepted types', type: 'textarea', rows: 3 }
    ]
  },
  {
    id: 'file-grid', label: 'File grid', category: 'File', icon: 'grid',
    defaults: { items: 8 },
    fields: [
      { key: 'items', label: 'Item count', type: 'number', min: 1, max: 50 }
    ]
  },

  /* ==== Pattern ==== */
  {
    id: 'responsive-grid', label: 'Responsive grid', category: 'Pattern', icon: 'grid-3x3',
    defaults: { columns: 12 },
    fields: [
      { key: 'columns', label: 'Column count', type: 'number', min: 2, max: 24 }
    ]
  },
  {
    id: 'split-view', label: 'Split view', category: 'Pattern', icon: 'split-v',
    defaults: { direction: 'horizontal', size: 50 },
    fields: [
      { key: 'direction', label: 'Direction', type: 'select', options: ['horizontal', 'vertical'] },
      { key: 'size', label: 'Split size', type: 'number', min: 0, max: 100 }
    ]
  }
];

const q = value => JSON.stringify(String(value == null ? '' : value));
const dq = value => '=${' + q(value) + '}';
const bool = value => Boolean(value);
const num = (value, fallback, min, max) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
};
const clampRows = value => Math.round(num(value, 4, 1, 8));
const safeColor = (value, fallback) => {
  const text = String(value == null ? '' : value).trim();
  if (/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(text)) return text.toLowerCase();
  if (/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(text)) return text.toLowerCase();
  return fallback;
};

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function componentKey(name) {
  return String(name || 'Example').replace(/[^a-z0-9]+/gi, '').replace(/^./, char => char.toUpperCase()) + 'Example';
}

export function labClasses(lab) {
  return STATE_LABS.filter(item => lab && lab[item.key]).map(item => 'is-' + item.key);
}

function importsFor(names, kitNames, standalone, usesState) {
  const lines = [];
  if (standalone) {
    lines.push('import { h } from "https://esm.sh/preact@10.26.4";');
    if (usesState) lines.push('import { useState } from "https://esm.sh/preact@10.26.4/hooks";');
    lines.push('import htm from "https://esm.sh/htm@3.1.1";');
    lines.push('', 'const html = htm.bind(h);');
  } else {
    if (usesState) lines.push('import { useState } from "https://esm.sh/preact@10.26.4/hooks";');
    lines.push('import { html' + (names.length ? ', ' + names.join(', ') : '') + ' } from "./shared.js";');
    if (kitNames.length) lines.push('import { ' + kitNames.join(', ') + ' } from "./ui-kit.js";');
  }
  return lines;
}

function wrapBody(body) {
  return [
    '    <div class=${"sand-studio-example " + previewState}>',
    body,
    '    </div>'
  ].join('\n');
}

function projectBody(entry, props, setup) {
  const classes = labClasses(setup.lab);
  const disabled = setup.lab && setup.lab.disabled;
  switch (entry.id) {
    case 'button':
      return wrapBody([
        '      <${Button} variant' + dq(props.variant) + ' size' + dq(props.size) + ' icon' + dq(props.icon || null) + ' iconPosition' + dq(props.iconPosition) + ' fullWidth={' + bool(props.fullWidth) + '} disabled={' + bool(disabled || props.disabled) + '} loading={' + bool(props.loading) + '} onClick=${handleClick}>${' + q(props.label) + '}</${Button}>'
      ].join('\n'), classes);
    case 'card':
      return wrapBody([
        '      <${Card} variant' + dq(props.variant) + ' interactive={' + bool(props.interactive) + '}>',
        '        <h2 class="text-base font-bold text-white">${' + q(props.title) + '}</h2>',
        '        <p class="text-xs text-sand-secondary">${' + q(props.body) + '}</p>',
        '      </${Card}>'
      ].join('\n'), classes);
    case 'pill':
      return wrapBody(['      <${PillButton} active=${active} disabled={' + bool(disabled || props.disabled) + '} onClick=${toggleActive}>${' + q(props.label) + '}</${PillButton}>'].join('\n'), classes);
    case 'switch':
      return wrapBody([
        '      <${Switch} checked=${enabled} label' + dq(props.label) + ' showLabel={' + bool(props.showLabel) + '} disabled={' + bool(disabled || props.disabled) + '} onChange=${setEnabled} />'
      ].join('\n'), classes);
    case 'input':
      return wrapBody([
        '      <label class="sand-field">',
        '        <span class="sand-field-label">${' + q(props.label) + '}</span>',
        '        <input class=${inputClass} value=${value} placeholder' + dq(props.placeholder) + ' disabled={' + bool(disabled || props.disabled) + '} onInput=${handleInput} />',
        '      </label>'
      ].join('\n'), classes);
    case 'combobox':
      return wrapBody([
        '      <${Combobox} label' + dq(props.label) + ' placeholder' + dq(props.placeholder) + ' options=${options} value=${value} onChange=${setValue} />'
      ].join('\n'), classes);
    case 'progress':
      return wrapBody([
        '      <${Progress} label' + dq(props.label) + ' value=${value} variant' + dq(props.variant) + ' size' + dq(props.size) + ' showValue={' + bool(props.showValue) + '} />',
        '      <input type="range" min="0" max="100" value=${value} onInput=${handleRange} aria-label="Adjust progress" class="sand-color-slider mt-3" />'
      ].join('\n'), classes);
    case 'spinner':
      return wrapBody([
        '      <${Spinner} pattern' + dq(props.pattern) + ' size' + dq(props.size) + ' speed={' + num(props.speed, 1, 0.25, 4) + '} reverse={' + bool(props.reverse) + '} color' + dq(safeColor(props.color, '#efbcd5')) + ' label' + dq(props.label) + ' />'
      ].join('\n'), classes);
    case 'badge':
      return wrapBody(['      <${StatusBadge} status' + dq(props.status) + ' tone' + dq(props.tone) + ' />'].join('\n'), classes);
    case 'alert':
      return wrapBody([
        '      ${visible ? html`',
        '        <div class=${alertClass}>',
        '          <strong class="text-sm font-bold text-white">${' + q(props.title) + '}</strong>',
        '          <p class="text-xs text-sand-secondary">${' + q(props.body) + '}</p>',
        '          <button type="button" onClick=${dismiss} aria-label="Dismiss alert">x</button>',
        '        </div>',
        '      ` : html`<${Button} onClick=${restore}>Restore alert</${Button}>`}'
      ].join('\n'), classes);
    case 'avatar':
      return wrapBody([
        '      <span class=${avatarClass} style=${avatarStyle}>${' + q(props.initials) + '}</span>'
      ].join('\n'), classes);
    case 'datatable':
      return wrapBody([
        '      <p class="text-xs text-sand-secondary">${' + q(props.title) + '}</p>',
        '      <${DataTable} columns=${columns} rows=${rows} searchable={' + bool(props.searchable) + '} selectable={' + bool(props.selectable) + '} pageSize={3} />'
      ].join('\n'), classes);
    case 'color':
      return wrapBody(['      <${ColorPicker} label' + dq(props.label) + ' value=${color} onChange=${setColor} />'].join('\n'), classes);
    default:
      return wrapBody(['      <p>Choose a component in Studio.</p>'], classes);
  }
}

function projectSetup(entry, props, shared, kit) {
  const lines = [];
  switch (entry.id) {
    case 'button':
      shared.push('Button');
      lines.push('  const [disabled, setDisabled] = useState(' + bool(props.disabled) + ');');
      lines.push('  const [loading, setLoading] = useState(' + bool(props.loading) + ');');
      lines.push('  const handleClick = () => window.showToast && window.showToast(' + q(props.label + ' pressed') + ', "mint");');
      lines.push('  const toggleDisabled = () => setDisabled(value => !value);');
      lines.push('  const toggleLoading = () => setLoading(value => !value);');
      break;
    case 'card':
      shared.push('Card');
      break;
    case 'pill':
      shared.push('PillButton');
      lines.push('  const [active, setActive] = useState(' + bool(props.active) + ');');
      lines.push('  const toggleActive = () => setActive(value => !value);');
      break;
    case 'switch':
      shared.push('Switch');
      lines.push('  const [enabled, setEnabled] = useState(' + bool(props.checked) + ');');
      break;
    case 'input':
      lines.push('  const [value, setValue] = useState(' + q(props.value) + ');');
      lines.push('  const handleInput = event => setValue(event.currentTarget.value);');
      lines.push('  const inputClass = ' + q('sand-input ' + (props.invalid ? 'is-invalid' : '')) + ';');
      break;
    case 'combobox':
      kit.push('Combobox');
      lines.push('  const options = [' + ['preact', 'react', 'vanilla', 'vue'].map(value => '{ value: ' + q(value) + ', label: ' + q(value[0].toUpperCase() + value.slice(1)) + ' }').join(', ') + '];');
      lines.push('  const [value, setValue] = useState(' + q(props.value) + ');');
      break;
    case 'progress':
      shared.push('Progress');
      lines.push('  const [value, setValue] = useState(' + num(props.value, 68, 0, 100) + ');');
      lines.push('  const handleRange = event => setValue(Number(event.currentTarget.value));');
      break;
    case 'spinner':
      shared.push('Spinner');
      break;
    case 'badge':
      shared.push('StatusBadge');
      break;
    case 'alert':
      shared.push('Button');
      lines.push('  const [visible, setVisible] = useState(true);');
      lines.push('  const dismiss = () => setVisible(false);');
      lines.push('  const restore = () => setVisible(true);');
      lines.push('  const alertClass = ' + q('sand-card p-4 flex flex-wrap items-start gap-3 sand-alert-' + props.tone) + ';');
      break;
    case 'avatar':
      lines.push('  const avatarClass = ' + q('sand-avatar sand-avatar--' + props.size) + ';');
      lines.push('  const avatarStyle = ' + q('background:' + safeColor(props.color, '#be97c6') + ';color:#14121a') + ';');
      break;
    case 'datatable':
      kit.push('DataTable');
      lines.push('  const rows = [' + Array.from({ length: clampRows(props.rows) }, (_, index) => '{ id: ' + (index + 1) + ', name: ' + q('Service ' + (index + 1)) + ', status: ' + q(index % 2 ? 'online' : 'idle') + ', owner: ' + q(index % 2 ? 'ops' : 'platform') + ' }').join(', ') + '];');
      lines.push('  const columns = [{ key: "name", label: "Name" }, { key: "status", label: "Status" }, { key: "owner", label: "Owner" }];');
      break;
    case 'color':
      kit.push('ColorPicker');
      lines.push('  const [color, setColor] = useState(' + q(safeColor(props.value, '#efbcd5')) + ');');
      break;
    default:
      break;
  }
  return lines;
}

function standaloneBody(entry, props, lab) {
  const classes = labClasses(lab);
  const disabled = lab && lab.disabled;
  switch (entry.id) {
    case 'button':
      return wrapBody([
        '      <button type="button" class=${buttonClass} disabled={' + bool(disabled || props.disabled) + '} onClick=${handleClick}>${' + q(props.label) + '}</button>'
      ].join('\n'), classes);
    case 'card':
      return wrapBody([
        '      <div class=${cardClass}>',
        '        <h2 class="text-base font-bold text-white">${' + q(props.title) + '}</h2>',
        '        <p class="text-xs text-sand-secondary">${' + q(props.body) + '}</p>',
        '      </div>'
      ].join('\n'), classes);
    case 'pill':
      return wrapBody(['      <button type="button" class=${pillClass} aria-pressed=${active} disabled={' + bool(disabled || props.disabled) + '} onClick=${toggleActive}>${' + q(props.label) + '}</button>'].join('\n'), classes);
    case 'switch':
      return wrapBody([
        '      <div class="flex items-center gap-3">',
        '        <button type="button" class=${switchClass} role="switch" aria-checked=${enabled} aria-label' + dq(props.label) + ' disabled={' + bool(disabled || props.disabled) + '} onClick=${toggleEnabled}><span class="sand-switch-thumb" aria-hidden="true"></span></button>',
        props.showLabel ? '        <span class="text-xs text-sand-secondary">${' + q(props.label) + '}</span>' : '',
        '      </div>'
      ].filter(Boolean).join('\n'), classes);
    case 'input':
      return wrapBody([
        '      <label class="sand-field">',
        '        <span class="sand-field-label">${' + q(props.label) + '}</span>',
        '        <input class=${inputClass} value=${value} placeholder' + dq(props.placeholder) + ' disabled={' + bool(disabled || props.disabled) + '} onInput=${handleInput} />',
        '      </label>'
      ].join('\n'), classes);
    case 'combobox':
      return wrapBody([
        '      <label class="sand-field">',
        '        <span class="sand-field-label">${' + q(props.label) + '}</span>',
        '        <select class="sand-select" value=${value} onChange=${handleSelect}>${options.map(option => html`<option value=${option.value}>${option.label}</option>`)}</select>',
        '      </label>'
      ].join('\n'), classes);
    case 'progress':
      return wrapBody([
        '      <div class="sand-progress" role="progressbar" aria-label' + dq(props.label) + ' aria-valuenow=${value} aria-valuemin="0" aria-valuemax="100"><div class="theme-bg-primary h-full" style=${progressStyle}></div></div>',
        '      <input type="range" min="0" max="100" value=${value} onInput=${handleRange} aria-label="Adjust progress" class="sand-color-slider mt-3" />'
      ].join('\n'), classes);
    case 'spinner':
      return wrapBody(['      <div class=${spinnerClass} style=${spinnerStyle} role="status" aria-label' + dq(props.label) + '></div>'].join('\n'), classes);
    case 'badge':
      return wrapBody(['      <span class=${badgeClass}>${' + q(props.status) + '}</span>'].join('\n'), classes);
    case 'alert':
      return wrapBody([
        '      ${visible ? html`',
        '        <div class=${alertClass}>',
        '          <strong>${' + q(props.title) + '}</strong>',
        '          <p>${' + q(props.body) + '}</p>',
        '          <button type="button" onClick=${dismiss} aria-label="Dismiss alert">x</button>',
        '        </div>',
        '      ` : html`<button type="button" onClick=${restore}>Restore alert</button>`}'
      ].join('\n'), classes);
    case 'avatar':
      return wrapBody(['      <span class=${avatarClass} style=${avatarStyle}>${' + q(props.initials) + '}</span>'].join('\n'), classes);
    case 'datatable':
      return wrapBody([
        '      <p class="text-xs text-sand-secondary">${' + q(props.title) + '}</p>',
        '      <table class="sand-table w-full text-xs">',
        '        <thead><tr><th>Name</th><th>Status</th><th>Owner</th></tr></thead>',
        '        <tbody>${rows.map(row => html`<tr key=${row.id}><td>${row.name}</td><td>${row.status}</td><td>${row.owner}</td></tr>`)}</tbody>',
        '      </table>'
      ].join('\n'), classes);
    case 'color':
      return wrapBody([
        '      <label class="sand-field">',
        '        <span class="sand-field-label">${' + q(props.label) + '}</span>',
        '        <input type="color" value=${color} onInput=${handleColor} />',
        '      </label>'
      ].join('\n'), classes);
    default:
      return wrapBody(['      <p>Choose a component in Studio.</p>'], classes);
  }
}

function standaloneSetup(entry, props, lab) {
  const lines = [];
  switch (entry.id) {
    case 'button':
      lines.push('  const buttonClass = ' + q('sand-btn sand-btn--' + props.variant + ' sand-btn--' + props.size + (props.fullWidth ? ' w-full' : '')) + ';');
      lines.push('  const handleClick = () => window.showToast && window.showToast(' + q(props.label + ' pressed') + ', "mint");');
      break;
    case 'card':
      lines.push('  const cardClass = ' + q('sand-card sand-card--' + props.variant + (props.interactive ? ' sand-card-interactive' : '')) + ';');
      break;
    case 'pill':
      lines.push('  const [active, setActive] = useState(' + bool(props.active) + ');');
      lines.push('  const toggleActive = () => setActive(value => !value);');
      lines.push('  const pillClass = ' + q('sand-pill-button' + (props.active ? ' active' : '')) + ';');
      lines.push('  const activeLabel = active;');
      break;
    case 'switch':
      lines.push('  const [enabled, setEnabled] = useState(' + bool(props.checked) + ');');
      lines.push('  const toggleEnabled = () => setEnabled(value => !value);');
      lines.push('  const switchClass = ' + q('sand-switch has-thumb' + (props.checked ? ' on' : '')) + ';');
      break;
    case 'input':
      lines.push('  const [value, setValue] = useState(' + q(props.value) + ');');
      lines.push('  const handleInput = event => setValue(event.currentTarget.value);');
      lines.push('  const inputClass = ' + q('sand-input ' + (props.invalid ? 'is-invalid' : '')) + ';');
      break;
    case 'combobox': {
      const options = ['preact', 'react', 'vanilla', 'vue'];
      lines.push('  const options = [' + options.map(value => '{ value: ' + q(value) + ', label: ' + q(value[0].toUpperCase() + value.slice(1)) + ' }').join(', ') + '];');
      lines.push('  const [value, setValue] = useState(' + q(props.value) + ');');
      lines.push('  const handleSelect = event => setValue(event.currentTarget.value);');
      break;
    }
    case 'progress':
      lines.push('  const [value, setValue] = useState(' + num(props.value, 68, 0, 100) + ');');
      lines.push('  const handleRange = event => setValue(Number(event.currentTarget.value));');
      lines.push('  const progressStyle = `width:${value}%`;');
      break;
    case 'spinner':
      lines.push('  const spinnerClass = ' + q('sand-spinner sand-spinner--' + props.pattern + ' sand-spinner--' + props.size) + ';');
      lines.push('  const spinnerStyle = ' + q('--spinner-duration:' + num(props.speed, 1, 0.25, 4) + 's;--spinner-direction:' + (props.reverse ? 'reverse' : 'normal') + ';color:' + safeColor(props.color, '#efbcd5')) + ';');
      break;
    case 'badge':
      lines.push('  const badgeClass = ' + q('sand-chip sand-chip--' + props.tone) + ';');
      break;
    case 'alert':
      lines.push('  const [visible, setVisible] = useState(true);');
      lines.push('  const dismiss = () => setVisible(false);');
      lines.push('  const restore = () => setVisible(true);');
      lines.push('  const alertClass = ' + q('sand-card p-4 flex flex-wrap gap-3 sand-alert-' + props.tone) + ';');
      break;
    case 'avatar':
      lines.push('  const avatarClass = ' + q('sand-avatar sand-avatar--' + props.size) + ';');
      lines.push('  const avatarStyle = ' + q('background:' + safeColor(props.color, '#be97c6') + ';color:#14121a') + ';');
      break;
    case 'datatable':
      lines.push('  const rows = [' + Array.from({ length: clampRows(props.rows) }, (_, index) => '{ id: ' + (index + 1) + ', name: ' + q('Service ' + (index + 1)) + ', status: ' + q(index % 2 ? 'online' : 'idle') + ', owner: ' + q(index % 2 ? 'ops' : 'platform') + ' }').join(', ') + '];');
      break;
    case 'color':
      lines.push('  const [color, setColor] = useState(' + q(safeColor(props.value, '#efbcd5')) + ');');
      lines.push('  const handleColor = event => setColor(event.currentTarget.value);');
      break;
    default:
      break;
  }
  return lines;
}

export function generateJsx(entry, props, lab, options) {
  const opts = options || {};
  const standalone = opts.standalone === true || opts.language === 'jsx-standalone';
  const name = componentKey(entry.label || entry.id);
  const shared = [];
  const kit = [];
  const setupLines = standalone ? standaloneSetup(entry, props, lab) : projectSetup(entry, props, shared, kit);
  const usesState = setupLines.some(line => line.includes('useState'));
  const head = importsFor(Array.from(new Set(shared)), Array.from(new Set(kit)), standalone, usesState);
  const wrapperClasses = labClasses(lab);
  const lines = head.concat([
    '',
    'export default function ' + name + '() {',
    '  const previewState = ' + q(wrapperClasses.join(' ')) + ';',
    ...setupLines,
    '',
    '  return html`',
    standalone ? standaloneBody(entry, props, lab) : projectBody(entry, props, { lab: lab }),
    '  `;',
    '}'
  ]);
  return lines.filter((line, index) => line !== '' || (index > 0 && lines[index - 1] !== '')).join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

export function generateHtml(entry, props, lab) {
  const classes = ['sand-studio-example'].concat(labClasses(lab));
  const value = key => escapeHtml(props[key]);
  const number = (key, fallback, min, max) => escapeHtml(num(props[key], fallback, min, max));
  let body;
  switch (entry.id) {
    case 'button':
      body = '<button type="button" class="sand-btn sand-btn--' + value('variant') + ' sand-btn--' + value('size') + (props.fullWidth ? ' w-full' : '') + '"' + (props.disabled || lab.disabled ? ' disabled' : '') + '>' + (props.icon ? '<i data-lucide="' + value('icon') + '"></i>' : '') + value('label') + '</button>';
      break;
    case 'card':
      body = '<div class="sand-card sand-card--' + value('variant') + (props.interactive ? ' sand-card-interactive' : '') + '"><h2 class="text-base font-bold text-white">' + value('title') + '</h2><p class="text-xs text-sand-secondary">' + value('body') + '</p></div>';
      break;
    case 'pill':
      body = '<button type="button" class="sand-pill-button' + (props.active ? ' active' : '') + '" aria-pressed="' + (props.active ? 'true' : 'false') + '"' + (props.disabled || lab.disabled ? ' disabled' : '') + '>' + value('label') + '</button>';
      break;
    case 'switch':
      body = (props.showLabel ? '<span class="text-xs text-sand-secondary">' + value('label') + '</span>' : '') + '<button type="button" class="sand-switch has-thumb' + (props.checked ? ' on' : '') + '" role="switch" aria-checked="' + (props.checked ? 'true' : 'false') + '" aria-label="' + value('label') + '"' + (props.disabled || lab.disabled ? ' disabled' : '') + '><span class="sand-switch-thumb" aria-hidden="true"></span></button>';
      break;
    case 'input':
      body = '<label class="sand-field"><span class="sand-field-label">' + value('label') + '</span><input class="sand-input' + (props.invalid ? ' is-invalid' : '') + '" value="' + value('value') + '" placeholder="' + value('placeholder') + '"' + (props.disabled || lab.disabled ? ' disabled' : '') + ' /></label>';
      break;
    case 'combobox':
      body = '<element data="combobox" label="' + value('label') + '" placeholder="' + value('placeholder') + '" options="preact,react,vanilla,vue" value="' + value('value') + '">' + value('label') + '</element>';
      break;
    case 'progress': {
      const progress = number('value', 68, 0, 100);
      body = '<div class="sand-progress" role="progressbar" aria-label="' + value('label') + '" aria-valuenow="' + progress + '" aria-valuemin="0" aria-valuemax="100"><div class="theme-bg-primary" style="width:' + progress + '%"></div></div>';
      if (props.showValue) body += '<span class="text-xs text-sand-secondary">' + progress + '%</span>';
      break;
    }
    case 'spinner':
      body = '<element data="spinner" pattern="' + value('pattern') + '" size="' + value('size') + '" speed="' + number('speed', 1, 0.25, 4) + '" reverse="' + bool(props.reverse) + '" color="' + escapeHtml(safeColor(props.color, '#efbcd5')) + '" label="' + value('label') + '">' + value('label') + '</element>';
      break;
    case 'badge':
      body = '<span class="sand-chip sand-chip--' + value('tone') + '">' + value('status') + '</span>';
      break;
    case 'alert':
      body = '<div class="sand-card p-4 flex flex-wrap gap-3 sand-alert-' + value('tone') + '"><strong class="text-sm font-bold text-white">' + value('title') + '</strong><p class="text-xs text-sand-secondary">' + value('body') + '</p></div>';
      break;
    case 'avatar':
      body = '<span class="sand-avatar sand-avatar--' + value('size') + '" style="background:' + escapeHtml(safeColor(props.color, '#be97c6')) + ';color:#14121a">' + value('initials') + '</span>';
      break;
    case 'datatable': {
      const rows = Array.from({ length: clampRows(props.rows) }, (_, index) => '<tr><td>Service ' + (index + 1) + '</td><td>' + (index % 2 ? 'online' : 'idle') + '</td><td>' + (index % 2 ? 'ops' : 'platform') + '</td></tr>').join('');
      body = '<div class="w-full"><p class="text-xs text-sand-secondary">' + value('title') + '</p><table class="sand-table w-full text-xs"><thead><tr><th>Name</th><th>Status</th><th>Owner</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      break;
    }
    case 'color':
      body = '<label class="sand-field"><span class="sand-field-label">' + value('label') + '</span><input type="color" value="' + escapeHtml(safeColor(props.value, '#efbcd5')) + '" /></label>';
      break;
    default:
      body = '<div class="sand-card"><p class="text-xs text-sand-secondary">Use the Preact / HTM output for this component.</p></div>';
  }
  return '<div class="' + escapeHtml(classes.join(' ')) + '">\n  ' + body + '\n</div>\n';
}

export function generateCss(entry, props, lab) {
  const accent = safeColor(props.color || props.value, '#efbcd5');
  const lines = [
    '.sand-studio-example {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  flex-wrap: wrap;',
    '  gap: 8px;',
    '  padding: 16px;',
    '  border: 1px solid var(--sand-border-default);',
    '  border-radius: 12px;',
    '  background: var(--sand-surface);',
    '  color: var(--sand-text-primary);',
    '  --example-accent: ' + accent + ';',
    '}',
    '',
    '.sand-studio-example > * {',
    '  max-width: 100%;',
    '}'
  ];
  labClasses(lab).forEach(key => {
    lines.push('', '.sand-studio-example.is-' + key + ' {');
    lines.push('  outline: 2px solid var(--example-accent);');
    lines.push('  outline-offset: 2px;');
    lines.push('}');
  });
  return lines.join('\n') + '\n';
}

export function generateText(entry, props, lab) {
  const fields = Object.keys(props).map(key => '  ' + key + ': ' + JSON.stringify(props[key])).join('\n');
  const states = labClasses(lab).join(', ') || 'default';
  return entry.label + '\nCategory: ' + entry.category + '\nProps:\n' + fields + '\nState lab: ' + states + '\n';
}

export function formatCode(source) {
  return String(source == null ? '' : source).split('\n').map(line => line.replace(/\s+$/, '')).join('\n');
}

function balanced(code, open, close) {
  let depth = 0;
  for (const char of code) {
    if (char === open) depth += 1;
    if (char === close) depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

export function validateGenerated(code, language) {
  const source = String(code == null ? '' : code);
  const issues = [];
  if (!source.trim()) return ['Generated output is empty.'];
  if (language === 'jsx' || language === 'jsx-standalone') {
    const names = [];
    let match;
    const importPattern = /\bimport\s+\{([^}]+)\}\s+from/g;
    while ((match = importPattern.exec(source)) !== null) {
      match[1].split(',').map(part => part.trim().split(/\s+as\s+/).pop()).filter(Boolean).forEach(name => names.push(name));
    }
    names.forEach(name => {
      if (names.indexOf(name) !== names.lastIndexOf(name)) issues.push('Duplicate import binding: ' + name);
    });
    if (!/return\s+html`/.test(source)) issues.push('Missing return html template.');
    if (!/export\s+default\s+function\s+[A-Za-z_$]/.test(source)) issues.push('Missing default component export.');
    if (!balanced(source, '{', '}')) issues.push('Unbalanced braces.');
    if (!balanced(source, '(', ')')) issues.push('Unbalanced parentheses.');
    if (!balanced(source, '[', ']')) issues.push('Unbalanced brackets.');
  } else if (language === 'html') {
    if (/\son[a-z]+\s*=/i.test(source)) issues.push('Inline event handlers are not allowed.');
    if (/javascript\s*:/i.test(source)) issues.push('javascript: URLs are not allowed.');
    if (/<script\b/i.test(source)) issues.push('Embedded scripts are not allowed.');
    if (!balanced(source, '<', '>')) issues.push('Unbalanced angle brackets.');
  } else if (language === 'css') {
    if (!balanced(source, '{', '}')) issues.push('Unbalanced CSS braces.');
    if (/expression\s*\(|javascript\s*:/i.test(source)) issues.push('Unsafe CSS expression detected.');
  }
  return issues;
}

export const GENERATOR_IDS = CATALOG.map(entry => entry.id);
