// js/stage-manager.js - PowerPoint風シーン一覧管理コンポーネント（ミニプレビュー＆タッチ長押し対応）
import { evaluateObjectAtTime } from './animator.js';
import { getShapeSvgPath, pointsToSvgPath, SHAPE_TYPES } from './shapes.js';

export class StageManager {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks;

    this.contextMenuTargetId = null;
    this.longPressTimer = null;

    this.initDOM();
    this.setupEventListeners();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="stage-strip-root vertical">
        <div class="stage-strip-header">
          <div class="stage-strip-title">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
              <line x1="8" y1="21" x2="16" y2="21"/>
              <line x1="12" y1="17" x2="12" y2="21"/>
            </svg>
            <span>シーン一覧</span>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="btn-add-stage-top" title="新しいシーンを追加する">
            + 追加
          </button>
        </div>

        <div class="stage-strip-scroll vertical allow-scroll-y" id="stage-cards-container">
          <!-- cards -->
        </div>

        <!-- コンテキストメニュー（右クリック・長押し・⋮ボタン） -->
        <div class="context-menu" id="stage-context-menu" style="display: none;">
          <div class="context-menu-item" data-action="continue">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
            <span>➡️ つづきから次を作る</span>
          </div>
          <div class="context-menu-item" data-action="duplicate">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
            <span>このシーンをふやす (コピー)</span>
          </div>
          <div class="context-menu-item" data-action="rename">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            <span>名前をかえる</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" data-action="add-new">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            <span>新しいシーンを追加</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item danger" data-action="delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
            <span>このシーンをけす</span>
          </div>
        </div>
      </div>
    `;

    this.cardsContainer = this.container.querySelector('#stage-cards-container');
    this.contextMenu = this.container.querySelector('#stage-context-menu');
    this.btnAddTop = this.container.querySelector('#btn-add-stage-top');
  }

  setupEventListeners() {
    this.btnAddTop.addEventListener('click', () => {
      if (this.callbacks.onAddStage) this.callbacks.onAddStage();
    });

    window.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#stage-context-menu') && !e.target.closest('.stage-more-btn')) {
        this.hideContextMenu();
      }
    });

    this.contextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item || !this.contextMenuTargetId) return;

      const action = item.getAttribute('data-action');
      const stageId = this.contextMenuTargetId;
      this.hideContextMenu();

      if (action === 'continue' && this.callbacks.onContinueStage) {
        this.callbacks.onContinueStage(stageId);
      } else if (action === 'duplicate' && this.callbacks.onDuplicateStage) {
        this.callbacks.onDuplicateStage(stageId);
      } else if (action === 'rename' && this.callbacks.onRenameStage) {
        this.callbacks.onRenameStage(stageId);
      } else if (action === 'add-new' && this.callbacks.onAddStage) {
        this.callbacks.onAddStage();
      } else if (action === 'delete' && this.callbacks.onDeleteStage) {
        this.callbacks.onDeleteStage(stageId);
      }
    });
  }

  showContextMenu(x, y, stageId) {
    this.contextMenuTargetId = stageId;
    this.contextMenu.style.display = 'block';
    const menuW = this.contextMenu.offsetWidth || 200;
    const menuH = this.contextMenu.offsetHeight || 160;
    const posX = Math.max(8, Math.min(window.innerWidth - menuW - 8, x));
    const posY = Math.max(8, Math.min(window.innerHeight - menuH - 8, y));
    this.contextMenu.style.left = `${posX}px`;
    this.contextMenu.style.top = `${posY}px`;
  }

  hideContextMenu() {
    this.contextMenu.style.display = 'none';
    this.contextMenuTargetId = null;
  }

  buildMiniPreviewSvg(stage) {
    const sw = stage.width || 800;
    const sh = stage.height || 450;
    const objs = [...(stage.objects || [])].reverse();
    let inner = '';

    objs.forEach(obj => {
      if (!obj.visible) return;
      const previewTime = (obj.keyframes && obj.keyframes.length > 0) ? obj.keyframes[0].time : 0;
      const st = evaluateObjectAtTime(obj, previewTime, this.state.pathType);
      const transform = `translate(${st.x}, ${st.y}) rotate(${st.rotation || 0})`;
      if (obj.type === SHAPE_TYPES.TEXT) {
        const fs = Math.max(18, st.fontSize || 24);
        const bw = Math.max(st.width || 160, 40);
        const bh = Math.max(st.height || 48, 30);
        const bg = (st.textBgColor && st.textBgColor !== 'transparent' && st.textBgColor !== 'none') ? st.textBgColor : 'none';
        const bd = ((st.textBorderWidth || 0) > 0 && st.textBorderColor && st.textBorderColor !== 'transparent' && st.textBorderColor !== 'none') ? st.textBorderColor : 'none';
        const boxSvg = (bg !== 'none' || bd !== 'none')
          ? `<rect x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" rx="8" fill="${bg}" stroke="${bd}" stroke-width="${st.textBorderWidth || 0}"/>`
          : '';
        inner += `<g transform="${transform}">${boxSvg}<text x="0" y="0" fill="${st.fillColor || '#000000'}" font-size="${fs}" font-family="${(st.fontFamily || 'sans-serif').replace(/"/g, '&quot;')}" font-weight="bold" text-anchor="middle" dominant-baseline="central">${String(st.text || 'T').slice(0, 10).replace(/[<>&]/g, '')}</text></g>`;
      } else if (obj.type === SHAPE_TYPES.IMAGE && obj.imageUrl) {
        inner += `<g transform="${transform}"><rect x="${-st.width / 2}" y="${-st.height / 2}" width="${st.width}" height="${st.height}" rx="6" fill="rgba(167,139,250,0.35)" stroke="#a78bfa" stroke-width="3"/></g>`;
      } else {
        const d = st.points ? pointsToSvgPath(st.points, st.width, st.height) : getShapeSvgPath(st.shape || obj.type, st.width, st.height);
        inner += `<g transform="${transform}"><path d="${d}" fill="${st.fillColor || '#2563eb'}" stroke="${st.strokeColor || '#ffffff'}" stroke-width="${Math.max(1, st.strokeWidth || 2)}"/></g>`;
      }
    });

    return `<svg class="stage-card-mini-svg" viewBox="0 0 ${sw} ${sh}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
  }

  render() {
    const { stages, currentStageId, isPlayingAllStages } = this.state;
    this.cardsContainer.innerHTML = '';

    stages.forEach((stage, index) => {
      const isSelected = stage.id === currentStageId;
      const card = document.createElement('div');
      card.className = `stage-card vertical ${isSelected ? 'selected' : ''} ${isSelected && isPlayingAllStages ? 'playing' : ''}`;
      card.setAttribute('data-stage-id', stage.id);

      const bgStyle = stage.backgroundImage
        ? `background-color: ${stage.backgroundColor || '#ffffff'}; background-image: url(${stage.backgroundImage}); background-size: cover; background-position: center;`
        : `background-color: ${stage.backgroundColor || '#ffffff'};`;

      const miniSvg = this.buildMiniPreviewSvg(stage);

      card.innerHTML = `
        <div class="stage-card-thumb" style="${bgStyle}">
          ${miniSvg}
          <div class="stage-card-badge">${index + 1}</div>
          <div class="stage-card-preview-mini">
            <span class="preview-obj-count">${stage.objects.length} 個</span>
          </div>
          <div class="stage-duration-tag">${stage.duration.toFixed(1)}秒</div>
        </div>
        <div class="stage-card-footer">
          <span class="stage-card-name" title="${stage.name}">${stage.name}</span>
          <button type="button" class="stage-more-btn" title="メニューを開く">⋮</button>
        </div>
      `;

      let didLongPress = false;
      card.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.stage-more-btn')) return;
        didLongPress = false;
        clearTimeout(this.longPressTimer);
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          this.longPressTimer = setTimeout(() => {
            didLongPress = true;
            this.showContextMenu(e.clientX, e.clientY, stage.id);
          }, 520);
        }
      });
      card.addEventListener('pointermove', () => clearTimeout(this.longPressTimer));
      card.addEventListener('pointerup', () => clearTimeout(this.longPressTimer));
      card.addEventListener('pointercancel', () => clearTimeout(this.longPressTimer));

      card.addEventListener('click', (e) => {
        if (didLongPress) {
          didLongPress = false;
          return;
        }
        if (e.target.closest('.stage-more-btn')) {
          e.stopPropagation();
          const rect = card.getBoundingClientRect();
          this.showContextMenu(rect.right - 10, rect.top, stage.id);
          return;
        }
        if (this.callbacks.onSelectStage) {
          this.callbacks.onSelectStage(stage.id);
        }
      });

      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.showContextMenu(e.clientX, e.clientY, stage.id);
      });

      this.cardsContainer.appendChild(card);
    });

    const addCard = document.createElement('div');
    addCard.className = 'stage-card add-card vertical';
    addCard.title = '新しいシーンを追加';
    addCard.innerHTML = `
      <div class="add-card-inner">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <line x1="12" y1="5" x2="12" y2="19"/>
          <line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        <span>新しいシーンを追加</span>
      </div>
    `;
    addCard.addEventListener('click', () => {
      if (this.callbacks.onAddStage) this.callbacks.onAddStage();
    });
    this.cardsContainer.appendChild(addCard);

    const contCard = document.createElement('div');
    contCard.className = 'stage-card add-card vertical';
    contCard.title = 'いまのシーンの最後の状態を引き継いで次のシーンを作る';
    contCard.innerHTML = `
      <div class="add-card-inner">
        <span style="font-size:15px;">➡️</span>
        <span>つづきから次へ</span>
      </div>
    `;
    contCard.addEventListener('click', () => {
      if (this.callbacks.onContinueStage) this.callbacks.onContinueStage(this.currentStageId);
    });
    this.cardsContainer.appendChild(contCard);
  }
}
