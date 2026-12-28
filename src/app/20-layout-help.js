
function makeRadialTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(90, 106, 130, .64)');
  gradient.addColorStop(0.38, 'rgba(60, 73, 93, .34)');
  gradient.addColorStop(0.7, 'rgba(31, 39, 51, .10)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeContactShadowTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0, 0, 0, .82)');
  gradient.addColorStop(0.3, 'rgba(0, 0, 0, .66)');
  gradient.addColorStop(0.54, 'rgba(0, 0, 0, .3)');
  gradient.addColorStop(0.78, 'rgba(0, 0, 0, .06)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const stageDisc = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeRadialTexture(),
    transparent: true,
    opacity: 1,
    depthWrite: false,
    toneMapped: false,
  }),
);
stageDisc.rotation.x = -Math.PI / 2;
stageDisc.renderOrder = 0;
stageGroup.add(stageDisc);

const contactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    toneMapped: false,
  }),
);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.renderOrder = 1;
stageGroup.add(contactShadow);

const shadowCatcher = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ opacity: 0.28 }),
);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = 0.001;
shadowCatcher.receiveShadow = true;
shadowCatcher.visible = false;
shadowCatcher.renderOrder = 1;
stageGroup.add(shadowCatcher);

let gridHelper = null;

const decoGroup = new THREE.Group();
{
  const geometry = new THREE.IcosahedronGeometry(1.85, 1);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: 0xd7ff63, transparent: true, opacity: 0.15, depthWrite: false }),
  );
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xd7ff63, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  decoGroup.add(edges, points);
  decoGroup.position.set(3.35, 2.15, -1.1);
  decoGroup.rotation.set(0.38, 0.65, 0.1);
  scene.add(decoGroup);
}


let lastFrameTime = performance.now();
let elapsedTime = 0;

function updateFileSub() {
  if (!state.fileSize) return;
  dom.fileSub.textContent = `${formatBytes(state.fileSize)} · ${t(state.materialModeKey)}`;
}

function updateProjectLinkUi() {
  const project = state.libraryProject;
  const linkable = Boolean(state.hasModel && project?.id);
  if (dom.btnProjectLink) {
    const showDirect = linkable && !state.viewOnly;
    dom.btnProjectLink.hidden = !showDirect;
    const label = t('libraryCopyLink');
    dom.btnProjectLink.title = label;
    dom.btnProjectLink.setAttribute(
      'aria-label',
      showDirect && project?.name ? `${label}: ${project.name}` : label,
    );
  }
  if (dom.btnViewLink) {
    dom.btnViewLink.hidden = !linkable;
    const label = t('viewLinkCopy');
    dom.btnViewLink.title = label;
    dom.btnViewLink.setAttribute(
      'aria-label',
      linkable && project?.name ? `${label}: ${project.name}` : label,
    );
  }
}

/**
 * The bottom file card shows the library project name for library projects
 * and falls back to the model file name for locally opened files.
 */
function updateFileHeading() {
  const project = state.libraryProject;
  const title = project?.name || state.fileName || 'model';
  dom.fileName.textContent = title;
  dom.fileName.title = title;
  document.title = `${title} - ParkPlan Studio`;
  updateProjectLinkUi();
  syncProjectUrl(project?.id || null);
}

function setFilebarCollapsed(collapsed) {
  dom.filebar.classList.toggle('collapsed', collapsed);
  dom.btnFileToggle.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? t('fileInfoShow') : t('fileInfoHide');
  dom.btnFileToggle.setAttribute('aria-label', label);
  dom.btnFileToggle.title = label;
}

function renderHelp() {
  const sections = t('helpSections');
  dom.helpBody.replaceChildren();
  if (!Array.isArray(sections)) return;

  for (const section of sections) {
    const group = document.createElement('section');
    group.className = 'help-group';

    const title = document.createElement('h3');
    title.textContent = section.title;
    group.append(title);

    const list = document.createElement('div');
    list.className = 'help-list';

    for (const item of section.items || []) {
      const row = document.createElement('div');
      row.className = 'help-row';

      const keys = document.createElement('span');
      keys.className = 'help-keys';
      (item.keys || []).forEach((key, index) => {
        if (index) {
          const plus = document.createElement('span');
          plus.className = 'help-plus';
          plus.textContent = '+';
          keys.append(plus);
        }
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        keys.append(kbd);
      });

      const label = document.createElement('span');
      label.className = 'help-label';
      label.textContent = item.text;

      row.append(keys, label);
      list.append(row);
    }

    group.append(list);
    dom.helpBody.append(group);
  }
}

function setHelpOpen(open) {
  const next = Boolean(open);
  if (state.helpOpen === next) return;

  state.helpOpen = next;
  document.body.classList.toggle('help-open', next);
  dom.helpOverlay.setAttribute('aria-hidden', String(!next));

  if (next) {
    setLangMenuOpen(false);
    requestAnimationFrame(() => dom.btnHelpClose.focus());
  } else {
    dom.btnHelp.focus({ preventScroll: true });
  }
}

function applyLanguage() {
  document.documentElement.lang = language;
  dom.langCurrentCode.textContent = language.toUpperCase();
  document.querySelectorAll('#langCurrent .lang-flag').forEach((flag) => {
    if (flag.dataset.flag === language) flag.removeAttribute('hidden');
    else flag.setAttribute('hidden', '');
  });
  document.querySelectorAll('.lang-option').forEach((option) => {
    const active = option.dataset.lang === language;
    option.classList.toggle('active', active);
    option.setAttribute('aria-selected', String(active));
  });

  document.querySelector('.brand-text small').textContent = t('tagline');
  dom.openButtonLabel.textContent = t('open');
  document.querySelector('.eyebrow').textContent = t('eyebrow');
  document.querySelector('.empty h1').innerHTML = t('headline');
  document.querySelector('.lede').innerHTML = t('lede');
  dom.openFolderLabel.textContent = t('folder');
  dom.chooseFilesLabel.textContent = t('files');
  document.querySelector('.micro').innerHTML = t('micro');

  const toolIds = ['btnElements', 'btnHideMode', 'btnReset', 'btnRotate', 'btnWire', 'btnGrid', 'btnRuler', 'btnWalk', 'btnShot'];
  toolIds.forEach((id, index) => {
    const button = document.getElementById(id);
    const label = t('tools')[index];
    button.dataset.label = label;
    button.title = label;
    button.setAttribute('aria-label', label.split(' · ')[0]);
  });
  if (typeof applyClashAuditLanguage === 'function') applyClashAuditLanguage();

  dom.walkTitle.textContent = t('walkTitle');
  dom.walkHelp.innerHTML = t('walkHelp');
  dom.walkLockHint.textContent = t('walkLock');
  dom.btnWalkExit.textContent = t('walkExit');
  syncWalkViewUi();

  dom.rulerTitle.textContent = t('rulerTitle');
  document.querySelectorAll('[data-ruler-mode]').forEach((button) => {
    const key = { points: 'rulerPoints', beam: 'rulerBeam', height: 'rulerHeight', angle: 'rulerAngle' }[button.dataset.rulerMode];
    if (key) button.textContent = t(key);
  });
  document.querySelectorAll('[data-ruler-unit]').forEach((button) => {
    const key = { mm: 'rulerUnitMm', cm: 'rulerUnitCm', m: 'rulerUnitM' }[button.dataset.rulerUnit];
    if (key) button.textContent = t(key);
  });
  dom.btnRulerClear.textContent = t('rulerClear');
  dom.btnRulerClose.setAttribute('aria-label', t('rulerClose'));
  updateRulerUI();
  if (state.rulerMode) {
    if (state.rulerResult) drawRulerResult();
    else if (state.rulerPoints.length) drawRulerPending();
    else if (state.rulerFirstEdge) drawRulerPendingEdge();
  }

  dom.btnLibraryLabel.textContent = t('library');
  dom.btnLibrary.title = t('library');
  dom.btnLibrary.setAttribute('aria-label', t('library'));
  dom.libraryTitle.textContent = t('libraryTitle');
  dom.librarySubtitle.textContent = state.viewOnly
    ? t('viewOnlySubtitle')
    : (state.libraryUnlocked ? t('librarySubtitle') : t('libraryLockedSubtitle'));
  dom.btnLibraryClose.setAttribute('aria-label', t('libraryClose'));
  dom.btnLibraryLock.textContent = t('libraryLockAction');
  dom.btnLibraryLock.setAttribute('aria-label', t('libraryLockAction'));
  dom.libraryEmptyTitle.textContent = t('libraryEmptyTitle');
  dom.libraryEmptyText.textContent = t('libraryEmptyText');
  dom.btnFacadeLabel.textContent = t('facade');
  dom.btnFacade.title = t('facade');
  dom.btnFacade.setAttribute('aria-label', t('facade'));
  if (dom.btnSidewalk) {
    dom.btnSidewalkLabel.textContent = t('sidewalk');
    dom.btnSidewalk.title = t('sidewalk');
    dom.btnSidewalk.setAttribute('aria-label', t('sidewalk'));
  }
  if (dom.btnSidewalkCancel) dom.btnSidewalkCancel.textContent = t('facadeOffsetCancel');
  if (dom.sidewalkEditLengthLabel) dom.sidewalkEditLengthLabel.textContent = t('sidewalkEditLength');
  if (dom.sidewalkEditWidthLabel) dom.sidewalkEditWidthLabel.textContent = t('sidewalkEditWidth');
  if (dom.sidewalkEditXLabel) dom.sidewalkEditXLabel.textContent = t('sidewalkEditX');
  if (dom.sidewalkEditYLabel) dom.sidewalkEditYLabel.textContent = t('sidewalkEditY');
  if (dom.sidewalkEditZLabel) dom.sidewalkEditZLabel.textContent = t('sidewalkEditZ');
  if (dom.sidewalkEditAngleLabel) dom.sidewalkEditAngleLabel.textContent = t('sidewalkEditAngle');
  if (dom.btnSidewalkEditorDelete) dom.btnSidewalkEditorDelete.textContent = t('sidewalkEditorDelete');
  if (dom.btnSidewalkEditorClose) {
    dom.btnSidewalkEditorClose.setAttribute('aria-label', t('sidewalkEditorClose'));
    dom.btnSidewalkEditorClose.title = t('sidewalkEditorClose');
  }
  if (typeof updateSidewalkHud === 'function') updateSidewalkHud();
  if (typeof refreshSidewalkPanelLanguage === 'function') refreshSidewalkPanelLanguage();
  dom.facadeTitle.textContent = t('facadeTitle');
  dom.facadeSubtitle.textContent = t('facadeSubtitle');
  dom.btnFacadeClose.setAttribute('aria-label', t('facadeClose'));
  dom.facadeOffsetTitle.textContent = t('facadeOffsetTitle');
  dom.facadeOffsetText.textContent = t('facadeOffsetText');
  dom.facadeOffsetUnit.textContent = t('facadeOffsetUnit');
  dom.facadeOffsetCancel.textContent = t('facadeOffsetCancel');
  dom.facadeOffsetApply.textContent = t('facadeOffsetApply');
  dom.facadeHeightLabel.textContent = t('facadeWallManualHeightLabel');
  dom.facadeHeightUnit.textContent = t('facadeOffsetUnit');
  dom.btnFacadeHeightApply.textContent = t('facadeWallManualHeightApply');
  setFilebarCollapsed(dom.filebar.classList.contains('collapsed'));
  dom.facadeElementsEyebrow.textContent = t('facadeElementsEyebrow');
  dom.facadeElementsTitle.textContent = t('facadeElementsTitle');
  dom.btnCloseFacadeElements.setAttribute('aria-label', t('facadeCloseElements'));
  dom.btnFacadeSaveLabel.textContent = t('facadeSaveButton');
  dom.btnShowAllFacadeElements.textContent = t('showAll');
  dom.btnShowAllFacadeElements.setAttribute('aria-label', t('showAll'));
  dom.btnCollapseAllFacadeGroups.textContent = t('collapseAll');
  dom.btnCollapseAllFacadeGroups.setAttribute('aria-label', t('collapseAll'));
  dom.btnFacadeSave.title = t('facadeSaveButton');
  dom.btnFacadeSave.setAttribute('aria-label', t('facadeSaveButton'));
  syncFacadeRoughnessControl();
  dom.facadeSaveNameLabel.textContent = t('facadeSaveNameLabel');
  dom.btnFacadeSaveCancel.textContent = t('facadeOffsetCancel');
  dom.facadeChipLabel.textContent = t('facadeElementsTitle');
  dom.facadeColorTitle.textContent = state.facadeColorGroup
    ? t('groupShaderColorTitle')
    : t('facadeColorTitle');
  dom.facadeColorSubtitle.textContent = state.facadeColorGroup
    ? (state.facadeColorGroup.label || t('groupShaderColorTitle'))
    : t('facadeColorSubtitle');
  dom.btnFacadeColorClose.setAttribute('aria-label', t('facadeColorClose'));
  if (dom.facadeColorSearch) {
    dom.facadeColorSearch.placeholder = t('facadeColorSearch');
    dom.facadeColorSearch.setAttribute('aria-label', t('facadeColorSearch'));
  }
  dom.facadeCustomLabel.textContent = t('facadeColorCustom');
  dom.btnFacadeCustomApply.textContent = t('facadeCustomApply');
  dom.facadeCustomColor.setAttribute('aria-label', t('facadeColorCustom'));
  renderFacadeColorOptions();
  if (state.facadeElements.length) renderFacadeElements();
  if (state.facadeSheets.length) renderFacadeSheetPanel(false);
  setFacadePanelOpen(state.facadePanelOpen);
  updateFacadeHud();
  dom.btnSettingsLabel.textContent = t('settings');
  dom.btnSettings.title = t('settings');
  dom.btnSettings.setAttribute('aria-label', t('settings'));
  dom.settingsEyebrow.textContent = 'ParkPlan Studio · Graphics';
  dom.settingsTitle.textContent = t('settingsTitle');
  dom.settingsHdrLabel.textContent = t('settingsHdr');
  dom.settingsHdrHint.textContent = t('settingsHdrHint');
  dom.settingsHdrPresetLabel.textContent = t('settingsHdrPreset');
  dom.settingsHdrUpload.textContent = t('settingsHdrUpload');
  dom.settingsDirectionalLabel.textContent = t('settingsDirectional');
  dom.settingsDirectionalHint.textContent = t('settingsDirectionalHint');
  dom.settingsShadowsLabel.textContent = t('settingsShadows');
  dom.settingsShadowsHint.textContent = t('settingsShadowsHint');
  dom.settingsSsaoLabel.textContent = t('settingsSsao');
  dom.settingsSsaoHint.textContent = t('settingsSsaoHint');
  refreshSettingsUi();
  dom.btnHelpLabel.textContent = t('help');
  dom.btnHelp.title = t('help');
  dom.btnHelp.setAttribute('aria-label', t('help'));
  dom.helpTitle.textContent = t('helpTitle');
  dom.helpSubtitle.textContent = t('helpSubtitle');
  dom.btnHelpClose.setAttribute('aria-label', t('helpClose'));
  dom.btnHelpDone.textContent = t('helpDone');
  renderHelp();
  dom.libraryLockTitle.textContent = t('libraryLockTitle');
  dom.libraryLockText.textContent = t('libraryLockText');
  dom.libraryPassword.placeholder = t('libraryPassword');
  dom.libraryPassword.setAttribute('aria-label', t('libraryPassword'));
  dom.libraryUnlockButton.textContent = t('libraryUnlock');
  dom.libraryRememberLabel.textContent = t('libraryRemember');
  dom.libraryLockError.textContent = t('libraryWrongPassword');

  document.querySelector('.elements-eyebrow').textContent = t('scene');
  document.querySelector('.elements-title-row h2').textContent = t('elements');
  dom.elementsSearch.placeholder = t('search');
  dom.elementsEmpty.textContent = t('none');
  dom.btnShowAllElements.textContent = t('showAll');
  dom.btnCloseElements.setAttribute('aria-label', t('close'));
  dom.elementsGroupNote.textContent = state.modelType === 'dae' ? t('byDae') : t('byMaterial');
  dom.dimensionsLabel.textContent = t('dims');
  dom.trisWord.textContent = t('tris');
  dom.vertsWord.textContent = t('verts');
  dom.meshWord.textContent = countWord(state.meshCount, 'mesh');
  document.getElementById('btnFixMaterials').textContent = t('folder');
  dom.hideSelectedLabel.textContent = t('hide');
  dom.btnClearSelection.setAttribute('aria-label', t('clear'));
  document.querySelector('.load-title').textContent = t('loader');
  document.querySelector('.drop-inner p').textContent = t('drop');
  document.querySelector('.drop-inner span').textContent = t('dropSub');

  updateFileSub();
  updateProjectLinkUi();
  for (const group of state.elementGroups) syncGroupShaderUi(group);
  if (dom.elementsSearch.value.trim()) applyElementSearch();
  else updatePanelMeta();
  updateSelectionBar();
  rebuildBeamBadges();
  syncCameraLanguage();
  window.dispatchEvent(new CustomEvent('holz-language-changed'));
}

