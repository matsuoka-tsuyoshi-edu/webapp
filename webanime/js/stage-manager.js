// js/stage-manager.js - PowerPoint風縦並びステージ（シーン）一覧管理コンポーネント

export class StageManager {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks; // onSelectStage, onAddStage, onDuplicateStage, onDeleteStage, onRenameStage

    this.contextMenuTargetId = null;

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
          <button class="btn btn-sm btn-secondary" id="btn-add-stage-top" title="新しいシーンを追加">
            + 追加
          </button>
        </div>

        <div class="stage-strip-scroll vertical" id="stage-cards-container">
          <!-- cards -->
        </div>

        <!-- 右クリックメニュー -->
        <div class="context-menu" id="stage-context-menu" style="display: none;">
          <div class="context-menu-item" data-action="duplicate">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
            <span>シーンを複製</span>
          </div>
          <div class="context-menu-item" data-action="rename">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            <span>名前を変更</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" data-action="add-new">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            <span>新規シーン追加</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item danger" data-action="delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
            <span>シーンを削除</span>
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

    window.addEventListener('click', (e) => {
      if (!e.target.closest('#stage-context-menu')) {
        this.hideContextMenu();
      }
    });

    this.contextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item || !this.contextMenuTargetId) return;

      const action = item.getAttribute('data-action');
      const stageId = this.contextMenuTargetId;
      this.hideContextMenu();

      if (action === 'duplicate' && this.callbacks.onDuplicateStage) {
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
    this.contextMenu.style.left = `${Math.min(window.innerWidth - 180, x)}px`;
    this.contextMenu.style.top = `${Math.min(window.innerHeight - 150, y)}px`;
  }

  hideContextMenu() {
    this.contextMenu.style.display = 'none';
    this.contextMenuTargetId = null;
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
        ? `background-color: ${stage.backgroundColor || '#000000'}; background-image: url(${stage.backgroundImage}); background-size: cover; background-position: center;`
        : `background-color: ${stage.backgroundColor || '#000000'};`;

      card.innerHTML = `
        <div class="stage-card-thumb" style="${bgStyle}">
          <div class="stage-card-badge">${index + 1}</div>
          <div class="stage-card-preview-mini">
            <span class="preview-obj-count">${stage.objects.length} 個</span>
          </div>
          <div class="stage-duration-tag">${stage.duration.toFixed(1)}s</div>
        </div>
        <div class="stage-card-footer">
          <span class="stage-card-name" title="${stage.name}">${stage.name}</span>
          <button class="stage-more-btn" title="メニュー">⋮</button>
        </div>
      `;

      card.addEventListener('click', (e) => {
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
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="12" y1="5" x2="12" y2="19"/>
          <line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        <span>+ シーン追加</span>
      </div>
    `;
    addCard.addEventListener('click', () => {
      if (this.callbacks.onAddStage) this.callbacks.onAddStage();
    });
    this.cardsContainer.appendChild(addCard);
  }
}
