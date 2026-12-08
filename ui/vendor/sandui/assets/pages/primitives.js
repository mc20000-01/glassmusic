/* UI Primitives page: small helpers for the token reference. */

function copyTokenGroup(name, tokens) {
  safeCopy(tokens);
  showToast('Copied ' + name + ' variables', 'mint');
}

function copySurfaceTokens() {
  copyTokenGroup('surface', '--sand-canvas: #000000;\n--sand-surface: #0c0c0e;\n--sand-elevated: #18181d;\n--sand-pill-active: #1c1c22;\n--sand-border-subtle: #1b1b20;\n--sand-border-hover: #383844;');
}

function copyAccentTokens() {
  copyTokenGroup('accent', '--sand-petal: #efbcd5;\n--sand-orchid: #d7aace;\n--sand-lilac: #be97c6;\n--sand-lavender: #a27cc4;\n--sand-purple: #8661c1;\n--sand-magenta: #c22887;\n--sand-mint: #bcefd5;\n--sand-sky: #bcd5ef;\n--sand-butter: #efdfbc;');
}

function updatePresetLabel(detail) {
  const label = document.getElementById('presetActiveName');
  if (label) label.innerText = detail.palette.name;
}

window.addEventListener('sand:themechange', event => updatePresetLabel(event.detail));
updatePresetLabel({ palette: themePalettes[activePaletteKey] });
