// js/stage.js - ステージの描画・複数選択・グループ化外接枠・サイズ変更ハンドル・アンテナ回転ハンドル・背景画像対応
import { evaluateObjectAtTime, catmullRom } from './animator.js';
import { pointsToSvgPath, getShapeSvgPath, SHAPE_TYPES, wrapTextLines } from './shapes.js';

export class Stage {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks;
    this.onSelectKeyframePoint = callbacks?.onSelectKeyframePoint;
    this.onAddKeyframeOnPath = callbacks?.onAddKeyframeOnPath;
    this.onKeyframePositionChanged = callbacks?.onKeyframePositionChanged;
    this.kfDragData = null; // onObjectMoved, onObjectsMoved, onObjectsResized, onObjectsRotated, onSelectionChanged, onObjectAdded, onDuplicateObjects, onGroupSelected, onUngroupSelected, onDeleteSelected

    this.width = 800;
    this.height = 450;

    // インタラクションモード: 'none' | 'move' | 'resize' | 'rotate' | 'rubberband'
    this.mode = 'none';
    this.dragStartClientPos = null;
    this.dragStartPositions = new Map();
    this.activeGhosts = [];
    this.isCloneDrag = false;
    this.pendingDeselectId = null;

    // リサイズ用状態
    this.resizeHandleType = null; // 'nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w'
    this.resizeInitialBox = null;
    this.resizeInitialStates = new Map();

    // 回転用状態
    this.rotateCenter = null;
    this.rotateStartAngle = 0;
    this.rotateInitialAngles = new Map();
    this.currentRotationDegree = 0;

    // ラバーバンド用
    this.rubberBandStart = null;
    this.lastPointerUpTime = 0;
    this.lastPointerUpPos = { x: 0, y: 0 };

    // 表示倍率 (Zoom) ＆ パン
    this.zoomMode = 'fit'; // 'fit' | 'manual'
    this.zoomScale = 1.0;  // 1.0 = 100%
    this.isSpacePressed = false;

    // 押さえながら複数選択 ＆ フリーハンドパス描画状態
    this.primaryHoldState = null;
    this.multiTouchSelecting = false;
    this.isDrawingMotionPath = false;
    this.isPathPointerDown = false;
    this.pathDrawTargetId = null;
    this.pathDrawPoints = [];
    this.pathDrawMode = 'line';
    this.pathDragPointIdx = -1;

    this.initDOM();
    this.setupEventListeners();
    this.setupZoomControls();
    this.updateStageLayout();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="stage-wrapper">
        <svg id="stage-svg" viewBox="0 0 ${this.width} ${this.height}" preserveAspectRatio="xMidYMid meet">
          <defs>
            <pattern id="smallGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.28)" stroke-width="1"/>
            </pattern>
            <pattern id="mainGrid" width="100" height="100" patternUnits="userSpaceOnUse">
              <rect width="100" height="100" fill="url(#smallGrid)"/>
              <path d="M 100 0 L 0 0 0 100" fill="none" stroke="rgba(148,163,184,0.5)" stroke-width="1.5"/>
            </pattern>
            <marker id="ghost-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#60a5fa" />
            </marker>
            <marker id="static-ghost-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
          </defs>

          <!-- 0. 背景レイヤー（色または画像） -->
          <g id="layer-background">
            <rect id="stage-bg-rect" width="${this.width}" height="${this.height}" fill="#ffffff"/>
            <image id="stage-bg-image" width="${this.width}" height="${this.height}" preserveAspectRatio="xMidYMid slice" style="display:none;"/>
            <rect id="stage-bg-grid" width="${this.width}" height="${this.height}" fill="url(#mainGrid)"/>
          </g>

          <!-- 1. 移動軌跡（モーションパス）レイヤー -->
          <g id="layer-motion-path"></g>

          <!-- 2. オニオンスキン / ゴーストレイヤー -->
          <g id="layer-ghost"></g>

          <!-- 3. オブジェクト描画レイヤー -->
          <g id="layer-objects"></g>

          <!-- 4. 選択枠 & マニピュレータ（回転・拡縮）レイヤー -->
          <g id="layer-selection"></g>

          <!-- 5. 一時ドラッグライン & フィードバック -->
          <g id="layer-drag-feedback"></g>

          <!-- 6. ラバーバンド範囲選択矩形 -->
          <rect id="rubber-band-rect" style="display:none;" fill="rgba(56, 189, 248, 0.15)" stroke="#38bdf8" stroke-width="1" stroke-dasharray="3,3" />
        </svg>

        <!-- ドロップ案内メッセージ -->
        <div class="empty-stage-hint" id="empty-stage-hint">
          <svg class="hint-icon" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          <p>「🧩 パーツ」リボンから図形や文字をタップ・ドラッグして置いてみよう！</p>
        </div>

        <!-- ステージ上メニュー（右クリック / 長押し / ⋯詳細：スクロール＆階層整列対応） -->
        <div class="context-menu" id="canvas-context-menu" style="display:none;">
          <button type="button" class="context-scroll-btn" id="ctx-scroll-up" style="display:none;" aria-label="上へスクロール">▲ 上へ</button>
          <div class="context-menu-scroll allow-scroll-y" id="canvas-context-menu-scroll">
            <div class="context-menu-item" data-action="edit-text" id="menu-item-edit-text">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
              </svg>
              <span>✏️ 文字を書き直す</span>
            </div>
            <div class="context-menu-item context-menu-has-submenu" data-action="text-transition-menu" id="menu-item-text-transition">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 7V4h16v3M9 20h6M12 4v16"/>
              </svg>
              <span>文字の変わり方</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              <div class="context-submenu" id="text-transition-submenu">
                <div class="context-menu-item" data-action="set-text-transition" data-transition="fade">
                  <span>✨ じわっと変わる（フェード）</span>
                </div>
                <div class="context-menu-item" data-action="set-text-transition" data-transition="step">
                  <span>⚡ パッと切り替わる</span>
                </div>
              </div>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="rotate-90">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
              </svg>
              <span>右に90°まわす</span>
            </div>
            <div class="context-menu-item" data-action="rotate-free">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85.83 6.72 2.24L21 8"/>
                <polygon points="21 3 21 8 16 8"/>
              </svg>
              <span>自由に回転させる...</span>
            </div>
            <div class="context-menu-item" data-action="rotate-reset">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <span>回転をもどす (0°)</span>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="skew-free">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="5 4 21 4 19 20 3 20"/>
              </svg>
              <span>ななめ変形（かたむける）...</span>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item context-menu-has-submenu" data-action="change-shape-menu" id="menu-item-change-shape">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
              <span>形のへんしん (モーフィング)</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              <div class="context-submenu" id="change-shape-submenu">
                <div class="context-menu-item" data-action="set-shape" data-shape="rect"><span>□ しかく</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="circle"><span>◯ まる</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="triangle"><span>△ さんかく</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="star"><span>⭐ 星</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="arrow"><span>➡ やじるし</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="burst"><span>💥 爆発</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="cross"><span>❌ バツ印</span></div>
              </div>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="bring-front"><span>⤊ いちばん前へ</span></div>
            <div class="context-menu-item" data-action="bring-forward"><span>↑ 1つ前へ</span></div>
            <div class="context-menu-item" data-action="send-backward"><span>↓ 1つ後ろへ</span></div>
            <div class="context-menu-item" data-action="send-back"><span>⤋ いちばん後ろへ</span></div>
            <div class="context-menu-divider"></div>
            <!-- 整列プルダウン（整列 → 横方向 / 縦方向 → 左・右・中央・均等） -->
            <div class="context-menu-item context-menu-has-submenu" data-action="align-menu" id="menu-item-align">
              <span>📐 整列（そろえる）</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              <div class="context-submenu" id="align-main-submenu">
                <div class="context-menu-item context-menu-has-submenu" data-action="align-h-menu" id="menu-item-align-h">
                  <span>↔ 横方向</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                  <div class="context-submenu" id="align-h-submenu">
                    <div class="context-menu-item" data-action="align-left"><span>⇤ 左にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-center-h"><span>↔ 中央（左右）にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-right"><span>⇥ 右にそろえる</span></div>
                    <div class="context-menu-item" data-action="distribute-h"><span>⫼ 横を均等にならべる</span></div>
                  </div>
                </div>
                <div class="context-menu-item context-menu-has-submenu" data-action="align-v-menu" id="menu-item-align-v">
                  <span>↕ 縦方向</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                  <div class="context-submenu" id="align-v-submenu">
                    <div class="context-menu-item" data-action="align-top"><span>⤒ 上（左端側）にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-center-v"><span>↕ 中央（上下）にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-bottom"><span>⤓ 下（右端側）にそろえる</span></div>
                    <div class="context-menu-item" data-action="distribute-v"><span>☰ 縦を均等にならべる</span></div>
                  </div>
                </div>
              </div>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="group"><span>⧉ グループにまとめる (Ctrl+G)</span></div>
            <div class="context-menu-item" data-action="ungroup"><span>⧈ グループをわける</span></div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="cut"><span>✂ 切り取り (Ctrl+X)</span></div>
            <div class="context-menu-item" data-action="copy"><span>📋 コピー (Ctrl+C)</span></div>
            <div class="context-menu-item" data-action="paste"><span>📥 貼り付け (Ctrl+V)</span></div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="duplicate"><span>❏ ふやす (複製)</span></div>
            <div class="context-menu-item danger" data-action="delete"><span>🗑 けす (削除)</span></div>
          </div>
          <button type="button" class="context-scroll-btn" id="ctx-scroll-down" style="display:none;" aria-label="下へスクロール">▼ 下へ</button>
        </div>
      </div>
    `;

    this.svg = this.container.querySelector('#stage-svg');
    this.bgRect = this.svg.querySelector('#stage-bg-rect');
    this.bgImage = this.svg.querySelector('#stage-bg-image');
    this.bgGrid = this.svg.querySelector('#stage-bg-grid');
    this.layerMotion = this.svg.querySelector('#layer-motion-path');
    this.layerGhost = this.svg.querySelector('#layer-ghost');
    this.layerObjects = this.svg.querySelector('#layer-objects');
    this.layerSelection = this.svg.querySelector('#layer-selection');
    this.layerDrag = this.svg.querySelector('#layer-drag-feedback');
    this.rubberBandRect = this.svg.querySelector('#rubber-band-rect');
    this.emptyHint = this.container.querySelector('#empty-stage-hint');
    this.canvasMenu = this.container.querySelector('#canvas-context-menu');
    this.canvasMenuScroll = this.container.querySelector('#canvas-context-menu-scroll');
    this.ctxScrollUp = this.container.querySelector('#ctx-scroll-up');
    this.ctxScrollDown = this.container.querySelector('#ctx-scroll-down');
  }

  getSVGPoint(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const transformed = pt.matrixTransform(ctm.inverse());
    return {
      x: Math.round(transformed.x),
      y: Math.round(transformed.y)
    };
  }

  getCurrentStage() {
    return this.state.stages.find(s => s.id === this.state.currentStageId) || this.state.stages[0];
  }

  getCurrentStageObjects() {
    const stage = this.getCurrentStage();
    return stage ? stage.objects : [];
  }

  setupEventListeners() {
    // HTML5 DnD ドロップ受け入れ
    this.svg.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      this.svg.classList.add('drag-over');
    });

    this.svg.addEventListener('dragleave', () => {
      this.svg.classList.remove('drag-over');
    });

    this.svg.addEventListener('drop', (e) => {
      e.preventDefault();
      this.svg.classList.remove('drag-over');
      const point = this.getSVGPoint(e.clientX, e.clientY);
      const rawData = e.dataTransfer.getData('application/json');
      if (rawData) {
        try {
          const itemData = JSON.parse(rawData);
          if (this.callbacks.onObjectAdded) {
            this.callbacks.onObjectAdded({
              ...itemData,
              x: Math.max(50, Math.min(this.width - 50, point.x)),
              y: Math.max(50, Math.min(this.height - 50, point.y))
            });
          }
        } catch (err) {
          console.error('Failed to parse dropped data:', err);
        }
      }
    });

    // 右クリックメニュー処理
    this.svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const targetObjEl = e.target.closest('[data-obj-id]');
      if (targetObjEl) {
        const objId = targetObjEl.getAttribute('data-obj-id');
        if (!this.state.selectedObjectIds.includes(objId)) {
          this.callbacks.onSelectionChanged([objId]);
        }
      }
      this.showCanvasMenu(e.clientX, e.clientY);
    });

    // ダブルタップ・ダブルクリックによる誤拡大・誤操作を厳格に抑止
    this.container.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    window.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#canvas-context-menu') && !e.target.closest('#btn-quick-more')) {
        this.hideCanvasMenu();
      }
    });

    if (this.canvasMenuScroll) {
      this.canvasMenuScroll.addEventListener('scroll', () => this.updateCanvasMenuScrollButtons());
    }
    this.ctxScrollUp?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.canvasMenuScroll?.scrollBy({ top: -140, behavior: 'smooth' });
    });
    this.ctxScrollDown?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.canvasMenuScroll?.scrollBy({ top: 140, behavior: 'smooth' });
    });

    this.canvasMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = e.target.closest('[data-action]');
      if (!item) return;
      const action = item.getAttribute('data-action');

      if (action === 'change-shape-menu' || action === 'text-transition-menu' || action === 'align-menu' || action === 'align-h-menu' || action === 'align-v-menu') {
        item.classList.toggle('submenu-open');
        requestAnimationFrame(() => this.updateCanvasMenuScrollButtons());
        return; // サブメニュー親のクリックは閉じない
      }

      if (action === 'set-shape') {
        const shape = item.getAttribute('data-shape');
        this.hideCanvasMenu();
        if (this.callbacks.onChangeShape) {
          this.callbacks.onChangeShape(shape);
        }
        return;
      }

      if (action === 'edit-text') {
        this.hideCanvasMenu();
        const selIds = this.state.selectedObjectIds;
        const textObj = this.getCurrentStageObjects().find(o => selIds.includes(o.id) && o.type === SHAPE_TYPES.TEXT);
        if (textObj) {
          const el = this.layerObjects.querySelector(`[data-obj-id="${textObj.id}"]`);
          this.startInlineTextEdit(textObj, el);
        }
        return;
      }

      if (action === 'set-text-transition') {
        const trans = item.getAttribute('data-transition');
        this.hideCanvasMenu();
        if (this.callbacks.onChangeTextTransition) {
          this.callbacks.onChangeTextTransition(trans);
        }
        return;
      }

      this.hideCanvasMenu();

      if (action === 'rotate-90' && this.callbacks.onRotateRelative) {
        this.callbacks.onRotateRelative(90);
      } else if (action === 'rotate-free' && this.callbacks.onOpenRotateDialog) {
        this.callbacks.onOpenRotateDialog();
      } else if (action === 'rotate-reset' && this.callbacks.onRotateAbsolute) {
        this.callbacks.onRotateAbsolute(0);
      } else if (action === 'skew-free' && this.callbacks.onOpenSkewDialog) {
        this.callbacks.onOpenSkewDialog();
      } else if (action === 'bring-front' && this.callbacks.onBringToFront) {
        this.callbacks.onBringToFront();
      } else if (action === 'bring-forward' && this.callbacks.onBringForward) {
        this.callbacks.onBringForward();
      } else if (action === 'send-backward' && this.callbacks.onSendBackward) {
        this.callbacks.onSendBackward();
      } else if (action === 'send-back' && this.callbacks.onSendToBack) {
        this.callbacks.onSendToBack();
      } else if (action === 'align-left' && this.callbacks.onAlign) {
        this.callbacks.onAlign('left');
      } else if (action === 'align-center-h' && this.callbacks.onAlign) {
        this.callbacks.onAlign('center-h');
      } else if (action === 'align-right' && this.callbacks.onAlign) {
        this.callbacks.onAlign('right');
      } else if (action === 'align-top' && this.callbacks.onAlign) {
        this.callbacks.onAlign('top');
      } else if (action === 'align-center-v' && this.callbacks.onAlign) {
        this.callbacks.onAlign('center-v');
      } else if (action === 'align-bottom' && this.callbacks.onAlign) {
        this.callbacks.onAlign('bottom');
      } else if (action === 'distribute-h' && this.callbacks.onAlign) {
        this.callbacks.onAlign('distribute-h');
      } else if (action === 'distribute-v' && this.callbacks.onAlign) {
        this.callbacks.onAlign('distribute-v');
      } else if (action === 'cut' && this.callbacks.onCutSelected) {
        this.callbacks.onCutSelected();
      } else if (action === 'copy' && this.callbacks.onCopySelected) {
        this.callbacks.onCopySelected();
      } else if (action === 'paste' && this.callbacks.onPasteClipboard) {
        this.callbacks.onPasteClipboard();
      } else if (action === 'group' && this.callbacks.onGroupSelected) {
        this.callbacks.onGroupSelected();
      } else if (action === 'ungroup' && this.callbacks.onUngroupSelected) {
        this.callbacks.onUngroupSelected();
      } else if (action === 'duplicate' && this.callbacks.onDuplicateObjects) {
        this.callbacks.onDuplicateObjects();
      } else if (action === 'delete' && this.callbacks.onDeleteSelected) {
        this.callbacks.onDeleteSelected();
      }
    });

    // ドラッグ中にCtrlキーを押した/離した時の動的検知（リアルタイム複製バッジ切り替え）
    window.addEventListener('keydown', (e) => {
      if (this.mode === 'move') {
        if (e.key === 'Control' || e.ctrlKey || e.metaKey) {
          if (!this.isCloneDrag) {
            this.isCloneDrag = true;
            this.svg.style.cursor = 'copy';
            this.render();
          }
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.mode === 'move') {
        if (e.key === 'Control' || (!e.ctrlKey && !e.metaKey)) {
          if (this.isCloneDrag) {
            this.isCloneDrag = false;
            this.svg.style.cursor = 'move';
            this.render();
          }
        }
      }
    });

    // ポインターダウン（移動 / リサイズ / 回転 / ラバーバンド / パス描画 / 押さえながら複数選択）
    this.longPressTimer = null;
    this.didLongPress = false;
    this.longPressStartPos = null;

    this.svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      // パスライン描画モード中（直線ドラッグ / ベジェ点タップ / フリーハンド）
      if (this.isDrawingMotionPath) {
        if (e.isPrimary === false) return;
        e.preventDefault();
        e.stopPropagation();
        const pt = this.getSVGPoint(e.clientX, e.clientY);
        this.isPathPointerDown = true;

        if (this.pathDrawMode === 'line') {
          this.pathDrawPoints = [pt, { ...pt }];
        } else if (this.pathDrawMode === 'bezier') {
          const hitIdx = this.pathDrawPoints.findIndex(p => Math.hypot(p.x - pt.x, p.y - pt.y) <= 16);
          if (hitIdx >= 0) {
            this.pathDragPointIdx = hitIdx;
          } else {
            this.pathDrawPoints.push(pt);
            this.pathDragPointIdx = this.pathDrawPoints.length - 1;
          }
          this.updatePathDrawBannerUI();
        } else {
          this.pathDrawPoints = [pt];
        }
        this.render();
        return;
      }

      // 1本目の指でオブジェクトを押さえたまま、2本目の指で他オブジェクトをタップして複数選択
      if (e.isPrimary === false) {
        if (this.primaryHoldState && this.primaryHoldState.isStill) {
          const secondTargetEl = e.target.closest('[data-obj-id]');
          const secondObjId = secondTargetEl ? secondTargetEl.getAttribute('data-obj-id') : null;
          if (secondObjId) {
            e.preventDefault();
            e.stopPropagation();
            clearTimeout(this.longPressTimer);
            this.multiTouchSelecting = true;
            this.mode = 'none';
            this.currentDelta = null;
            this.activeGhosts = [];
            this.activeSnapGuides = null;
            document.getElementById('stage-quick-bar')?.classList.remove('is-dragging');

            const secondObj = this.getCurrentStageObjects().find(o => o.id === secondObjId);
            const targetIds = (secondObj && secondObj.groupId)
              ? this.getCurrentStageObjects().filter(o => o.groupId === secondObj.groupId).map(o => o.id)
              : [secondObjId];

            let nextSel = [...this.state.selectedObjectIds];
            const alreadyAll = targetIds.every(id => nextSel.includes(id));
            if (alreadyAll && nextSel.length > targetIds.length) {
              nextSel = nextSel.filter(id => !targetIds.includes(id));
            } else {
              nextSel = Array.from(new Set([...nextSel, ...targetIds]));
            }
            this.callbacks?.onSelectionChanged?.(nextSel);
          }
        }
        return;
      }

      this.didLongPress = false;
      this.multiTouchSelecting = false;
      clearTimeout(this.longPressTimer);

      const rotateHandle = e.target.closest('[data-rotate-handle]');
      const resizeHandle = e.target.closest('[data-resize-handle]');
      const targetObjEl = e.target.closest('[data-obj-id]');
      const selectionBoxEl = e.target.closest('[data-selection-box]');

      if (this.state.selectedObjectIds.length > 0) {
        this.lastActiveObjId = this.state.selectedObjectIds[0];
      }

      const isMotionPathClick = e.target.closest && (e.target.closest('.motion-path-kf-point') || e.target.closest('.motion-path-line') || e.target.closest('[data-motion-path-obj-id]'));
      if (isMotionPathClick) {
        return;
      }

      if (rotateHandle) {
        this.primaryHoldState = null;
        this.startRotate(e);
      } else if (resizeHandle) {
        this.primaryHoldState = null;
        const handleType = resizeHandle.getAttribute('data-resize-handle');
        this.startResize(e, handleType);
      } else if (targetObjEl || (selectionBoxEl && this.state.selectedObjectIds.length > 0)) {
        const objId = targetObjEl ? targetObjEl.getAttribute('data-obj-id') : null;
        const obj = objId ? this.getCurrentStageObjects().find(o => o.id === objId) : null;
        if (obj && obj.locked) return;

        let newSelection = [...this.state.selectedObjectIds];
        this.pendingDeselectId = null;
        const isMulti = e.shiftKey || !!this.state.touchMultiSelect;

        if (objId) {
          if (isMulti) {
            if (newSelection.includes(objId)) {
              this.pendingDeselectId = objId;
            } else {
              if (obj.groupId) {
                const groupMembers = this.getCurrentStageObjects().filter(o => o.groupId === obj.groupId).map(o => o.id);
                const leaderMember = this.getCurrentStageObjects().find(o => o.groupId === obj.groupId && o.id === o.groupLeaderId);
                const ordered = leaderMember ? [leaderMember.id, ...groupMembers.filter(id => id !== leaderMember.id)] : groupMembers;
                newSelection = Array.from(new Set([...newSelection, ...ordered]));
              } else {
                newSelection.push(objId);
              }
              if (this.callbacks.onSelectionChanged) {
                this.callbacks.onSelectionChanged(newSelection);
              }
            }
          } else {
            if (!newSelection.includes(objId)) {
              if (obj.groupId) {
                const groupMembers = this.getCurrentStageObjects().filter(o => o.groupId === obj.groupId).map(o => o.id);
                const leaderMember = this.getCurrentStageObjects().find(o => o.groupId === obj.groupId && o.id === o.groupLeaderId);
                newSelection = leaderMember ? [leaderMember.id, ...groupMembers.filter(id => id !== leaderMember.id)] : groupMembers;
              } else {
                newSelection = [objId];
              }
              if (this.callbacks.onSelectionChanged) {
                this.callbacks.onSelectionChanged(newSelection);
              }
            }
          }
        }

        this.primaryHoldState = {
          objId: objId || newSelection[0],
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          isStill: true
        };

        // オブジェクト上の長押し（480ms）でサブメニューを真下に表示（タッチ・ペン・マウス対応）
        this.callbacks?.onHideQuickBar?.();
        this.longPressStartPos = { x: e.clientX, y: e.clientY };
        this.longPressTimer = setTimeout(() => {
          if (this.multiTouchSelecting) return;
          this.didLongPress = true;
          this.mode = 'none';
          this.currentDelta = null;
          this.dragStartGroupBox = null;
          this.activeSnapGuides = null;
          this.activeGhosts = [];
          document.getElementById('stage-quick-bar')?.classList.remove('is-dragging');
          this.render();
          this.callbacks?.onShowQuickBar?.();
        }, 480);

        this.startMove(e, newSelection);
      } else {
        this.primaryHoldState = null;
        this.callbacks?.onHideQuickBar?.();
        if (!e.shiftKey && !this.state.touchMultiSelect) {
          if (this.callbacks.onSelectionChanged) {
            this.callbacks.onSelectionChanged([]);
          }
        }
        this.startRubberBand(e);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.isDrawingMotionPath && this.isPathPointerDown && e.isPrimary !== false) {
        e.preventDefault();
        let pt = this.getSVGPoint(e.clientX, e.clientY);
        if (this.pathDrawMode === 'line' && this.pathDrawPoints.length >= 1) {
          if (e.shiftKey) pt = this._snapLineEndpoint(this.pathDrawPoints[0], pt);
          this.pathDrawPoints[1] = pt;
          this.render();
        } else if (this.pathDrawMode === 'bezier') {
          if (this.pathDragPointIdx >= 0 && this.pathDrawPoints[this.pathDragPointIdx]) {
            this.pathDrawPoints[this.pathDragPointIdx] = pt;
            this.render();
          }
        } else {
          const last = this.pathDrawPoints[this.pathDrawPoints.length - 1];
          if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 6) {
            this.pathDrawPoints.push(pt);
            this.render();
          }
        }
        return;
      }

      if (e.isPrimary === false) return;
      if (this.primaryHoldState && this.primaryHoldState.isStill) {
        if (Math.hypot(e.clientX - this.primaryHoldState.clientX, e.clientY - this.primaryHoldState.clientY) > 8) {
          this.primaryHoldState.isStill = false;
        }
      }
      if (this.longPressStartPos && Math.hypot(e.clientX - this.longPressStartPos.x, e.clientY - this.longPressStartPos.y) > 8) {
        clearTimeout(this.longPressTimer);
      }
      if (this.mode === 'move') {
        this.updateMove(e);
      } else if (this.mode === 'resize') {
        this.updateResize(e);
      } else if (this.mode === 'rotate') {
        this.updateRotate(e);
      } else if (this.mode === 'rubberband') {
        this.updateRubberBand(e);
      } else if (this.mode === 'kf-point-drag') {
        this.updateKeyframePointDrag(e);
      }
    });

    const finishPointerInteraction = (e) => {
      if (this.isDrawingMotionPath && this.isPathPointerDown && e.isPrimary !== false) {
        this.isPathPointerDown = false;
        let pt = this.getSVGPoint(e.clientX, e.clientY);

        if (this.pathDrawMode === 'line') {
          const p0 = this.pathDrawPoints[0];
          if (p0 && e.shiftKey) pt = this._snapLineEndpoint(p0, pt);
          if (!p0 || Math.hypot(pt.x - p0.x, pt.y - p0.y) < 12) {
            this.pathDrawPoints = [];
            this.render();
            return;
          }
          this._finishPathDraw('line', [p0, pt]);
          return;
        }

        if (this.pathDrawMode === 'bezier') {
          if (this.pathDragPointIdx >= 0 && this.pathDrawPoints[this.pathDragPointIdx]) {
            this.pathDrawPoints[this.pathDragPointIdx] = pt;
          }
          this.pathDragPointIdx = -1;
          this.updatePathDrawBannerUI();
          this.render();
          return;
        }

        const last = this.pathDrawPoints[this.pathDrawPoints.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2) {
          this.pathDrawPoints.push(pt);
        }
        this._finishPathDraw('freehand', [...this.pathDrawPoints]);
        return;
      }

      if (e.isPrimary === false) return;

      clearTimeout(this.longPressTimer);
      this.longPressStartPos = null;
      this.primaryHoldState = null;

      if (this.multiTouchSelecting) {
        this.multiTouchSelecting = false;
        this.pendingDeselectId = null;
        this.mode = 'none';
        return;
      }

      if (this.didLongPress) {
        this.didLongPress = false;
        this.mode = 'none';
        return;
      }

      const now = Date.now();
      const dt = now - this.lastPointerUpTime;
      const dist = Math.hypot(e.clientX - this.lastPointerUpPos.x, e.clientY - this.lastPointerUpPos.y);

      const wasInsideSvg = this.svg && this.svg.contains(e.target);
      if (wasInsideSvg) {
        this.lastPointerUpTime = now;
        this.lastPointerUpPos = { x: e.clientX, y: e.clientY };
      }

      if (this.mode === 'move') {
        this.endMove(e);
      } else if (this.mode === 'resize') {
        this.endResize(e);
      } else if (this.mode === 'rotate') {
        this.endRotate(e);
      } else if (this.mode === 'rubberband') {
        this.endRubberBand(e);
      } else if (this.mode === 'kf-point-drag') {
        this.endKeyframePointDrag(e);
      }
      this.mode = 'none';
    };
    window.addEventListener('pointerup', finishPointerInteraction);
    window.addEventListener('pointercancel', finishPointerInteraction);

    // 1. Ctrl + マウスホイールでステージ表示倍率をズーム変更
    this.container.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.88;
        this.setZoom(this.zoomScale * factor, false);
      }
    }, { passive: false });

    // 2. スペースキー押下中のパン（手のひらツール）モード
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) {
        this.isSpacePressed = true;
        if (!this.mode || this.mode === 'none') {
          this.container.style.cursor = 'grab';
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.isSpacePressed = false;
        if (this.container.style.cursor === 'grab') {
          this.container.style.cursor = '';
        }
      }
    });

    // 3. パン（マウス中ボタン または スペース+左ドラッグでキャンバス平行移動）
    let isPanning = false;
    let panStartX = 0, panStartY = 0;
    let scrollStartX = 0, scrollStartY = 0;

    this.container.addEventListener('pointerdown', (e) => {
      if (e.button === 1 || (e.button === 0 && this.isSpacePressed)) {
        isPanning = true;
        panStartX = e.clientX;
        panStartY = e.clientY;
        scrollStartX = this.container.scrollLeft;
        scrollStartY = this.container.scrollTop;
        this.container.style.cursor = 'grabbing';
        e.preventDefault();
        e.stopPropagation();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (isPanning) {
        const dx = e.clientX - panStartX;
        const dy = e.clientY - panStartY;
        this.container.scrollLeft = scrollStartX - dx;
        this.container.scrollTop = scrollStartY - dy;
      }
    });

    window.addEventListener('pointerup', () => {
      if (isPanning) {
        isPanning = false;
        this.container.style.cursor = this.isSpacePressed ? 'grab' : '';
      }
    });

    // 4. ウィンドウやスプリッターリサイズ時の自動フィット
    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.zoomMode === 'fit') {
          this.updateStageLayout();
        }
      });
      this.resizeObserver.observe(this.container);
    }
  }

  // --- 表示倍率 (Zoom) 管理 ---
  updateStageLayout() {
    const wrapper = this.container.querySelector('.stage-wrapper');
    if (!wrapper) return;

    const baseW = this.width || 800;
    const baseH = this.height || 450;
    const padding = window.innerWidth <= 820 ? 18 : 34;

    const containerW = Math.max(150, this.container.clientWidth - padding);
    const containerH = Math.max(150, this.container.clientHeight - padding);

    let displayW, displayH;

    if (this.zoomMode === 'fit') {
      const scale = Math.min(containerW / baseW, containerH / baseH);
      this.zoomScale = Math.max(0.1, scale);
      displayW = Math.round(baseW * this.zoomScale);
      displayH = Math.round(baseH * this.zoomScale);
    } else {
      displayW = Math.round(baseW * this.zoomScale);
      displayH = Math.round(baseH * this.zoomScale);
    }

    wrapper.style.width = `${displayW}px`;
    wrapper.style.height = `${displayH}px`;
    wrapper.style.aspectRatio = `${baseW} / ${baseH}`;
    wrapper.scrollLeft = 0;
    wrapper.scrollTop = 0;

    // 文字入力エディタが開いている最中にiPadキーボード等でリサイズされた場合もフォント・位置を同期
    if (this._activeInlineEdit) {
      const { editor, state } = this._activeInlineEdit;
      if (editor && editor.style.display !== 'none' && state) {
        const scaleY = displayH / baseH;
        editor.style.fontSize = `${Math.max(12, (state.fontSize || 24) * scaleY)}px`;
      }
    }

    this.updateZoomUI();
    requestAnimationFrame(() => this.updateQuickBarPosition());
  }

  setZoom(newScale, isFit = false) {
    if (isFit) {
      this.zoomMode = 'fit';
    } else {
      this.zoomMode = 'manual';
      this.zoomScale = Math.min(5.0, Math.max(0.2, newScale));
    }
    this.updateStageLayout();
  }

  updateZoomUI() {
    const textEl = document.getElementById('zoom-level-text');
    if (!textEl) return;
    const pct = Math.round(this.zoomScale * 100);
    if (this.zoomMode === 'fit') {
      textEl.textContent = `フィット (${pct}%)`;
    } else {
      textEl.textContent = `${pct}%`;
    }
  }

  setupZoomControls() {
    const btnZoomOut = document.getElementById('btn-zoom-out');
    const btnZoomIn = document.getElementById('btn-zoom-in');
    const btnStageFocus = document.getElementById('btn-stage-focus-mode');
    const btnZoomMenu = document.getElementById('btn-zoom-preset-menu');
    const zoomMenu = document.getElementById('zoom-popup-menu');

    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setZoom(this.zoomScale * 0.85, false);
      });
    }

    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setZoom(this.zoomScale * 1.15, false);
      });
    }

    if (btnStageFocus) {
      btnStageFocus.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks?.onToggleStageFocusMode?.();
      });
    }

    if (btnZoomMenu && zoomMenu) {
      btnZoomMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const isShown = zoomMenu.style.display === 'block';
        zoomMenu.style.display = isShown ? 'none' : 'block';
      });

      zoomMenu.addEventListener('click', (e) => {
        const item = e.target.closest('[data-zoom]');
        if (!item) return;
        const val = item.getAttribute('data-zoom');
        if (val === 'fit') {
          this.setZoom(1.0, true);
        } else {
          this.setZoom(parseFloat(val) || 1.0, false);
        }
        zoomMenu.style.display = 'none';
      });

      window.addEventListener('click', () => {
        zoomMenu.style.display = 'none';
      });
    }
  }

  showCanvasMenu(x, y) {
    const count = this.state.selectedObjectIds.length;
    const hasGroup = this.state.selectedObjectIds.some(id => {
      const obj = this.getCurrentStageObjects().find(o => o.id === id);
      return obj && obj.groupId;
    });

    const hasShape = this.state.selectedObjectIds.some(id => {
      const obj = this.getCurrentStageObjects().find(o => o.id === id);
      return obj && obj.type !== SHAPE_TYPES.IMAGE && obj.type !== SHAPE_TYPES.TEXT;
    });

    const hasText = this.state.selectedObjectIds.some(id => {
      const obj = this.getCurrentStageObjects().find(o => o.id === id);
      return obj && obj.type === SHAPE_TYPES.TEXT;
    });

    const itemMap = {
      'edit-text': count === 1 && hasText,
      'text-transition-menu': count >= 1 && hasText,
      'group': count >= 2,
      'ungroup': hasGroup,
      'align-menu': count >= 2,
      'align-h-menu': count >= 2,
      'align-v-menu': count >= 2,
      'align-left': count >= 2,
      'align-center-h': count >= 2,
      'align-right': count >= 2,
      'align-top': count >= 2,
      'align-center-v': count >= 2,
      'align-bottom': count >= 2,
      'distribute-h': count >= 3,
      'distribute-v': count >= 3,
      'rotate-90': count >= 1,
      'rotate-free': count >= 1,
      'rotate-reset': count >= 1,
      'skew-free': count >= 1,
      'change-shape-menu': count >= 1 && hasShape,
      'bring-front': count >= 1,
      'bring-forward': count >= 1,
      'send-backward': count >= 1,
      'send-back': count >= 1,
      'cut': count >= 1,
      'copy': count >= 1,
      'duplicate': count >= 1,
      'delete': count >= 1
    };

    Object.entries(itemMap).forEach(([action, enabled]) => {
      const el = this.canvasMenu.querySelector(`[data-action="${action}"]`);
      if (el) {
        el.classList.toggle('disabled', !enabled);
        if (!enabled) {
          if (action.startsWith('distribute')) el.title = '等間隔整列には3つ以上のオブジェクトが必要です';
          else if (action.startsWith('align') || action === 'group') el.title = '2つ以上のオブジェクトが必要です';
          else el.title = '';
        } else {
          el.title = '';
        }
      }
    });

    this.canvasMenu.querySelectorAll('.submenu-open').forEach(el => el.classList.remove('submenu-open'));
    this.canvasMenu.style.display = 'flex';
    if (this.canvasMenuScroll) this.canvasMenuScroll.scrollTop = 0;

    // 実寸を測って画面内に必ず収まる位置へ配置（下端で切れる場合は上へ逃がす）
    const rect = this.canvasMenu.getBoundingClientRect();
    const menuW = rect.width || 224;
    const menuH = rect.height || Math.min(460, window.innerHeight - 16);
    const posX = Math.max(8, Math.min(window.innerWidth - menuW - 8, x));
    const posY = Math.max(8, Math.min(window.innerHeight - menuH - 8, y));
    this.canvasMenu.style.left = `${Math.round(posX)}px`;
    this.canvasMenu.style.top = `${Math.round(posY)}px`;

    this.updateCanvasMenuScrollButtons();
  }

  updateCanvasMenuScrollButtons() {
    const s = this.canvasMenuScroll;
    if (!s) return;
    const canScroll = s.scrollHeight > s.clientHeight + 2;
    if (this.ctxScrollUp) {
      this.ctxScrollUp.style.display = (canScroll && s.scrollTop > 2) ? 'flex' : 'none';
    }
    if (this.ctxScrollDown) {
      this.ctxScrollDown.style.display = (canScroll && s.scrollTop + s.clientHeight < s.scrollHeight - 2) ? 'flex' : 'none';
    }
  }

  // テキストオブジェクトのインライン直接編集（SVG座標の%配置でiPadキーボード・ズーム時も完全一致）
  startInlineTextEdit(obj, targetObjEl) {
    if (this._finishInlineTextEdit) {
      this._finishInlineTextEdit(true);
    }

    const stageWrapper = this.container.querySelector('.stage-wrapper') || this.container;
    let editor = stageWrapper.querySelector('#stage-inline-text-editor');
    if (!editor) {
      editor = document.createElement('textarea');
      editor.id = 'stage-inline-text-editor';
      editor.className = 'stage-inline-text-editor';
      stageWrapper.appendChild(editor);
    }

    const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
    const baseW = this.width || 800;
    const baseH = this.height || 450;
    const rawW = Math.max(state.width || 160, 40);
    const rawH = Math.max(state.height || 48, 30);

    // .stage-wrapper は SVG と同一アスペクト比で100%一致するため、%指定により画面リサイズやiPadキー表示中も絶対にズレない
    const leftPct = ((state.x - rawW / 2) / baseW) * 100;
    const topPct = ((state.y - rawH / 2) / baseH) * 100;
    const widthPct = (rawW / baseW) * 100;
    const heightPct = (rawH / baseH) * 100;

    const svgRect = this.svg.getBoundingClientRect();
    const scaleY = (svgRect.height > 0 ? svgRect.height / baseH : (this.zoomScale || 1));

    const currentText = (state.text !== undefined && state.text !== null) ? state.text : 'テキスト';
    editor.value = currentText;
    editor.style.display = 'block';
    editor.style.left = `${leftPct}%`;
    editor.style.top = `${topPct}%`;
    editor.style.right = 'auto';
    editor.style.bottom = 'auto';
    editor.style.width = `${widthPct}%`;
    editor.style.height = `${heightPct}%`;
    editor.style.minWidth = '0px';
    editor.style.minHeight = '0px';
    editor.style.transformOrigin = 'center center';
    editor.style.transform = state.rotation ? `rotate(${state.rotation}deg)` : 'none';
    const effectiveFontSize = Math.max(12, (state.fontSize || 24) * scaleY);
    editor.style.fontSize = `${effectiveFontSize}px`;
    editor.style.fontFamily = state.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
    const isDarkTheme = document.documentElement.getAttribute('data-theme') === 'dark';
    editor.style.color = state.fillColor || (isDarkTheme ? '#ffffff' : '#000000');
    editor.style.background = (state.textBgColor && state.textBgColor !== 'transparent' && state.textBgColor !== 'none')
      ? state.textBgColor
      : 'transparent';
    editor.style.borderColor = (state.textBorderColor && state.textBorderColor !== 'transparent' && state.textBorderColor !== 'none')
      ? state.textBorderColor
      : '#38bdf8';
    editor.style.textAlign = state.textAlign || 'center';
    editor.placeholder = '文字を入力 (Enter: 改行 / 外側タップ or Ctrl+Enter: 確定)';
    editor.title = 'Enter: 改行 | 他の場所をタップ / Ctrl+Enter: 確定 | Esc: 取消';

    this._activeInlineEdit = { objId: obj.id, editor, state };

    const resetWrapperScroll = () => {
      stageWrapper.scrollLeft = 0;
      stageWrapper.scrollTop = 0;
      if (this.zoomMode === 'fit') {
        this.container.scrollLeft = 0;
        this.container.scrollTop = 0;
      }
      if (window.scrollX || window.scrollY) {
        window.scrollTo(0, 0);
      }
    };

    const textEl = targetObjEl ? (targetObjEl.querySelector('text') || targetObjEl) : null;
    if (textEl) textEl.style.opacity = '0';

    const openTime = Date.now();
    let isFinished = false;

    const finishEdit = (commit = true) => {
      if (isFinished) return;
      isFinished = true;
      editor.style.display = 'none';
      if (textEl) textEl.style.opacity = '1';
      this._activeInlineEdit = null;
      this._finishInlineTextEdit = null;

      editor.removeEventListener('keydown', onKeyDown);
      editor.removeEventListener('blur', onBlur);
      editor.removeEventListener('input', onInput);
      editor.removeEventListener('pointerdown', onEditorPointerDown);
      editor.removeEventListener('mousedown', onEditorPointerDown);
      window.removeEventListener('pointerdown', onOutsidePointerDown, true);

      if (commit) {
        let val = editor.value;
        if (!val.trim()) {
          val = 'テキスト';
        }
        if (this.callbacks.onTextChange) {
          this.callbacks.onTextChange(obj.id, val);
        }
      }
    };
    this._finishInlineTextEdit = finishEdit;

    const onOutsidePointerDown = (ev) => {
      if (Date.now() - openTime < 140) return;
      if (ev.target !== editor && !editor.contains(ev.target)) {
        finishEdit(true);
      }
    };

    const onKeyDown = (e) => {
      // Enter単体は改行（複数行対応）
      // Ctrl+Enter または Cmd+Enter で確定
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        finishEdit(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finishEdit(false);
      }
    };

    const onBlur = () => {
      // 起動直後350ms以内のblurはマウスアップ等による誤判定とみなし無視してフォーカス維持
      if (Date.now() - openTime < 350) {
        try { editor.focus({ preventScroll: true }); } catch (_) { editor.focus(); }
        resetWrapperScroll();
        return;
      }
      finishEdit(true);
    };

    const onInput = () => {
      if (editor.scrollHeight > editor.clientHeight + 2) {
        const wrapH = stageWrapper.clientHeight || baseH;
        editor.style.height = `${((editor.scrollHeight + 8) / wrapH) * 100}%`;
      }
      resetWrapperScroll();
    };

    const onEditorPointerDown = (e) => {
      e.stopPropagation();
    };

    editor.addEventListener('keydown', onKeyDown);
    editor.addEventListener('blur', onBlur);
    editor.addEventListener('input', onInput);
    editor.addEventListener('pointerdown', onEditorPointerDown);
    editor.addEventListener('mousedown', onEditorPointerDown);
    window.addEventListener('pointerdown', onOutsidePointerDown, true);

    resetWrapperScroll();
    try { editor.focus({ preventScroll: true }); } catch (_) { editor.focus(); }
    setTimeout(() => {
      if (isFinished) return;
      try {
        editor.focus({ preventScroll: true });
        editor.select();
      } catch (_) {}
      resetWrapperScroll();
    }, 30);
  }

  hideCanvasMenu() {
    this.canvasMenu.style.display = 'none';
  }

    // --- 0. 軌跡キーフレーム制御点ドラッグ (Motion Path Keyframe Drag) ---
  startKeyframePointDrag(e, objId, kfId) {
    const obj = this.getCurrentStageObjects().find(o => o.id === objId);
    if (!obj || !obj.keyframes) return;
    const kf = obj.keyframes.find(k => k.id === kfId);
    if (!kf) return;

    this.mode = 'kf-point-drag';
    this.kfDragData = {
      objId: obj.id,
      kfId: kf.id,
      kfTime: kf.time,
      startX: kf.x,
      startY: kf.y,
      currentX: kf.x,
      currentY: kf.y,
      startClientX: e.clientX,
      startClientY: e.clientY,
      hasMoved: false
    };

    // キーフレームを選択状態にし、再生ヘッドをこのキーフレームの時刻にシーク
    (this.callbacks?.onSelectKeyframePoint || this.onSelectKeyframePoint)?.(obj.id, kf.id, kf.time);

    this.svg.style.cursor = 'grabbing';

    // ドラッグ中のゴーストプレビュー（オブジェクトの形・色をマウスに追従表示）
    this.activeGhosts = [{
      objId: obj.id,
      x: kf.x,
      y: kf.y,
      width: kf.width || 60,
      height: kf.height || 60,
      rotation: kf.rotation || 0,
      fillColor: kf.fillColor || obj.fillColor || '#ef4444',
      strokeColor: kf.strokeColor || '#ffffff',
      strokeWidth: kf.strokeWidth || 2,
      shape: kf.shape || obj.type || 'rect',
      type: obj.type,
      text: kf.text || obj.text,
      fontSize: kf.fontSize || obj.fontSize,
      imageUrl: obj.imageUrl,
      points: kf.points
    }];

    this.render();
  }

  updateKeyframePointDrag(e) {
    if (!this.kfDragData) return;
    const obj = this.getCurrentStageObjects().find(o => o.id === this.kfDragData.objId);
    if (!obj || !obj.keyframes) return;
    const kf = obj.keyframes.find(k => k.id === this.kfDragData.kfId);
    if (!kf) return;

    const currentPoint = this.getSVGPoint(e.clientX, e.clientY);
    const dist = Math.hypot(e.clientX - this.kfDragData.startClientX, e.clientY - this.kfDragData.startClientY);
    if (dist > 5) {
      this.kfDragData.hasMoved = true;
    }
    if (!this.kfDragData.hasMoved) return;

    let newX = Math.round(currentPoint.x);
    let newY = Math.round(currentPoint.y);

    if (e.shiftKey) {
      const dx = Math.abs(newX - this.kfDragData.startX);
      const dy = Math.abs(newY - this.kfDragData.startY);
      if (dx > dy) newY = this.kfDragData.startY;
      else newX = this.kfDragData.startX;
    }

    kf.x = newX;
    kf.y = newY;
    this.kfDragData.currentX = newX;
    this.kfDragData.currentY = newY;

    if (this.activeGhosts && this.activeGhosts.length > 0) {
      this.activeGhosts[0].x = newX;
      this.activeGhosts[0].y = newY;
    }

    // インスペクターの座標数値をリアルタイム同期
    const inputX = document.getElementById('prop-pos-x');
    const inputY = document.getElementById('prop-pos-y');
    if (inputX) inputX.value = newX;
    if (inputY) inputY.value = newY;

    this.render();
  }

  endKeyframePointDrag(e) {
    if (!this.kfDragData) {
      this.mode = 'none';
      return;
    }

    const { objId, kfId, startX, startY, currentX, currentY, hasMoved, startClientX, startClientY } = this.kfDragData;
    this.mode = 'none';
    this.kfDragData = null;
    this.activeGhosts = [];
    this.svg.style.cursor = 'default';

    if (hasMoved && (startX !== currentX || startY !== currentY)) {
      if (this.callbacks?.onKeyframePositionChanged) {
        this.callbacks.onKeyframePositionChanged(objId, kfId, currentX, currentY);
      }
    } else if (!hasMoved) {
      const cx = (e && Number.isFinite(e.clientX)) ? e.clientX : startClientX;
      const cy = (e && Number.isFinite(e.clientY)) ? e.clientY : startClientY;
      this.callbacks?.onKeyframePointTapped?.(objId, kfId, cx, cy);
    }
    this.render();
  }

  // --- 1. 移動 (Move: スマートガイドライン ＆ グリッド吸着対応) ---
  computeMoveSnapping(rawDx, rawDy) {
    const box = this.dragStartGroupBox;
    if (!box) return { dx: rawDx, dy: rawDy, guides: { x: null, y: null } };

    const SNAP_THRESHOLD = 9;
    const GRID_SIZE = 20;
    const sw = this.width || 800;
    const sh = this.height || 450;
    const selectedIds = this.state.selectedObjectIds || [];
    const objects = this.getCurrentStageObjects();
    const { currentTime, pathType } = this.state;

    // ターゲット収集：ステージ中央 ＋ 周囲の他オブジェクト
    const xTargets = [{ pos: sw / 2, isCenter: true }];
    const yTargets = [{ pos: sh / 2, isCenter: true }];

    objects.forEach((obj) => {
      if (!obj.visible || selectedIds.includes(obj.id)) return;
      const st = evaluateObjectAtTime(obj, currentTime, pathType);
      if (st.visible === false || (st.opacity !== undefined && st.opacity <= 0.001)) return;
      const hw = (st.width || 40) / 2;
      const hh = (st.height || 40) / 2;
      xTargets.push({ pos: st.x }, { pos: st.x - hw }, { pos: st.x + hw });
      yTargets.push({ pos: st.y }, { pos: st.y - hh }, { pos: st.y + hh });
    });

    const candCx = box.cx + rawDx;
    const candMinX = box.minX + rawDx;
    const candMaxX = box.maxX + rawDx;

    let bestDx = rawDx;
    let minDiffX = SNAP_THRESHOLD + 0.001;
    let guideX = null;

    xTargets.forEach((t) => {
      const checks = t.isCenter ? [candCx] : [candCx, candMinX, candMaxX];
      checks.forEach((anchorVal) => {
        const diff = t.pos - anchorVal;
        if (Math.abs(diff) < minDiffX) {
          minDiffX = Math.abs(diff);
          bestDx = rawDx + diff;
          guideX = t.pos;
        }
      });
    });

    const candCy = box.cy + rawDy;
    const candMinY = box.minY + rawDy;
    const candMaxY = box.maxY + rawDy;

    let bestDy = rawDy;
    let minDiffY = SNAP_THRESHOLD + 0.001;
    let guideY = null;

    yTargets.forEach((t) => {
      const checks = t.isCenter ? [candCy] : [candCy, candMinY, candMaxY];
      checks.forEach((anchorVal) => {
        const diff = t.pos - anchorVal;
        if (Math.abs(diff) < minDiffY) {
          minDiffY = Math.abs(diff);
          bestDy = rawDy + diff;
          guideY = t.pos;
        }
      });
    });

    // スマートガイド未吸着の軸に、グリッド吸着がONなら「枠の左上」を20px単位で吸着
    if (this.state.gridSnapEnabled !== false) {
      if (guideX === null) {
        const snappedMinX = Math.round((box.minX + rawDx) / GRID_SIZE) * GRID_SIZE;
        bestDx = snappedMinX - box.minX;
      }
      if (guideY === null) {
        const snappedMinY = Math.round((box.minY + rawDy) / GRID_SIZE) * GRID_SIZE;
        bestDy = snappedMinY - box.minY;
      }
    }

    return {
      dx: Math.round(bestDx * 10) / 10,
      dy: Math.round(bestDy * 10) / 10,
      guides: { x: guideX, y: guideY }
    };
  }

  startMove(e, selectedIds) {
    if (selectedIds.length === 0) return;
    this.mode = 'move';
    this.dragStartClientPos = { x: e.clientX, y: e.clientY };
    this.dragStartGroupBox = this.calculateSelectionBoundingBox();
    this.activeSnapGuides = null;
    this.isCloneDrag = !!(e.ctrlKey || e.metaKey);
    this.svg.style.cursor = this.isCloneDrag ? 'copy' : 'move';
    document.getElementById('stage-quick-bar')?.classList.add('is-dragging');

    this.dragStartPositions.clear();
    this.activeGhosts = [];

    const objects = this.getCurrentStageObjects();
    selectedIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        this.dragStartPositions.set(id, { x: state.x, y: state.y, state: { ...state } });
        this.activeGhosts.push({
          objId: id,
          x: state.x,
          y: state.y,
          width: state.width,
          height: state.height,
          rotation: state.rotation,
          fillColor: state.fillColor,
          strokeColor: state.strokeColor,
          strokeWidth: state.strokeWidth,
          shape: state.shape,
          type: obj.type,
          text: state.text,
          fontSize: state.fontSize,
          imageUrl: obj.imageUrl,
          points: state.points
        });
      }
    });

    e.preventDefault();
  }

  updateMove(e) {
    const currentPoint = this.getSVGPoint(e.clientX, e.clientY);
    const startPoint = this.getSVGPoint(this.dragStartClientPos.x, this.dragStartClientPos.y);
    let dx = currentPoint.x - startPoint.x;
    let dy = currentPoint.y - startPoint.y;

    if (e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }

    const snapped = this.computeMoveSnapping(dx, dy);
    dx = snapped.dx;
    dy = snapped.dy;
    this.activeSnapGuides = snapped.guides;

    this.isCloneDrag = !!(e.ctrlKey || e.metaKey);
    this.svg.style.cursor = this.isCloneDrag ? 'copy' : 'move';

    this.currentDelta = { dx, dy };
    this.render();
  }

  endMove(e) {
    const delta = this.currentDelta || { dx: 0, dy: 0 };
    const dist = Math.hypot(delta.dx, delta.dy);
    const wasClone = this.isCloneDrag || (e && (e.ctrlKey || e.metaKey));
    this.currentDelta = null;
    this.dragStartGroupBox = null;
    this.activeSnapGuides = null;
    this.isCloneDrag = false;
    this.activeGhosts = [];
    this.mode = 'none';
    this.svg.style.cursor = 'default';
    document.getElementById('stage-quick-bar')?.classList.remove('is-dragging');

    if (dist > 2) {
      this.pendingDeselectId = null;
      if (wasClone && this.callbacks.onDuplicateObjects) {
        this.callbacks.onDuplicateObjects(delta.dx, delta.dy);
      } else if (this.callbacks.onObjectsMoved) {
        this.callbacks.onObjectsMoved(Array.from(this.dragStartPositions.keys()), delta.dx, delta.dy);
      }
    } else {
      // 移動距離が極小（クリックと判定）で、かつShiftクリックで解除待ちだった場合
      if (this.pendingDeselectId) {
        const newSelection = this.state.selectedObjectIds.filter(id => id !== this.pendingDeselectId);
        this.pendingDeselectId = null;
        if (this.callbacks.onSelectionChanged) {
          this.callbacks.onSelectionChanged(newSelection);
        }
      } else {
        // テキストオブジェクト専用のダブルタップ（ダブルクリック）文字編集起動
        if (this.state.selectedObjectIds.length === 1 && e) {
          const selObj = this.getCurrentStageObjects().find(o => o.id === this.state.selectedObjectIds[0]);
          if (selObj && selObj.type === SHAPE_TYPES.TEXT) {
            const nowTap = Date.now();
            const isDoubleTap = this.lastTextTap &&
              this.lastTextTap.objId === selObj.id &&
              (nowTap - this.lastTextTap.time) < 420 &&
              Math.hypot((e.clientX || 0) - this.lastTextTap.x, (e.clientY || 0) - this.lastTextTap.y) < 32;
            if (isDoubleTap) {
              this.lastTextTap = null;
              const targetEl = this.layerObjects?.querySelector(`[data-obj-id="${selObj.id}"]`);
              this.startInlineTextEdit(selObj, targetEl);
              return;
            }
            this.lastTextTap = { objId: selObj.id, time: nowTap, x: e.clientX || 0, y: e.clientY || 0 };
          } else {
            this.lastTextTap = null;
          }
        } else {
          this.lastTextTap = null;
        }
        this.render();
      }
    }
  }

  // --- 2. リサイズ (Resize: 対角・対面ハンドルを基準にしたオートシェイプ拡縮) ---
  startResize(e, handleType) {
    this.mode = 'resize';
    this.resizeHandleType = handleType;
    this.dragStartClientPos = { x: e.clientX, y: e.clientY };

    const selectedIds = this.state.selectedObjectIds;
    const objects = this.getCurrentStageObjects();
    this.resizeInitialStates.clear();
    this.currentResizeTransform = new Map();

    selectedIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        this.resizeInitialStates.set(id, { ...state });
      }
    });

    this.resizeInitialBox = this.calculateSelectionBoundingBox();
    e.preventDefault();
    e.stopPropagation();
  }

  updateResize(e) {
    if (!this.resizeInitialBox || this.resizeInitialStates.size === 0) return;

    const currentPoint = this.getSVGPoint(e.clientX, e.clientY);
    const startPoint = this.getSVGPoint(this.dragStartClientPos.x, this.dragStartClientPos.y);
    const dx = currentPoint.x - startPoint.x;
    const dy = currentPoint.y - startPoint.y;

    const selectedIds = this.state.selectedObjectIds;
    const isSingle = selectedIds.length === 1;

    this.currentResizeTransform = new Map();

    if (isSingle) {
      // 単一オブジェクト（回転している場合も考慮したローカル座標系アンカー計算）
      const objId = selectedIds[0];
      const initState = this.resizeInitialStates.get(objId);
      if (!initState) return;

      const rot = (initState.rotation || 0);
      const rad = rot * Math.PI / 180;
      const cosT = Math.cos(rad);
      const sinT = Math.sin(rad);

      // ワールド変位をオブジェクトローカル座標系へ変換
      const localDx = dx * cosT + dy * sinT;
      const localDy = -dx * sinT + dy * cosT;

      const W0 = initState.width;
      const H0 = initState.height;
      const minSize = 15;

      let newW = W0;
      let newH = H0;
      let deltaLocalX = 0;
      let deltaLocalY = 0;

      const isKeepAspect = e.shiftKey; // Shiftキーで縦横比維持（Office標準）

      switch (this.resizeHandleType) {
        case 'se': // 右下ドラッグ -> 左上が固定
          newW = Math.max(minSize, W0 + localDx);
          newH = Math.max(minSize, H0 + localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = (newW - W0) / 2;
          deltaLocalY = (newH - H0) / 2;
          break;

        case 'nw': // 左上ドラッグ -> 右下が固定
          newW = Math.max(minSize, W0 - localDx);
          newH = Math.max(minSize, H0 - localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = -(newW - W0) / 2;
          deltaLocalY = -(newH - H0) / 2;
          break;

        case 'ne': // 右上ドラッグ -> 左下が固定
          newW = Math.max(minSize, W0 + localDx);
          newH = Math.max(minSize, H0 - localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = (newW - W0) / 2;
          deltaLocalY = -(newH - H0) / 2;
          break;

        case 'sw': // 左下ドラッグ -> 右上が固定
          newW = Math.max(minSize, W0 - localDx);
          newH = Math.max(minSize, H0 + localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = -(newW - W0) / 2;
          deltaLocalY = (newH - H0) / 2;
          break;

        case 'e': // 右中央ドラッグ -> 左端が固定
          newW = Math.max(minSize, W0 + localDx);
          newH = H0;
          deltaLocalX = (newW - W0) / 2;
          deltaLocalY = 0;
          break;

        case 'w': // 左中央ドラッグ -> 右端が固定
          newW = Math.max(minSize, W0 - localDx);
          newH = H0;
          deltaLocalX = -(newW - W0) / 2;
          deltaLocalY = 0;
          break;

        case 's': // 下中央ドラッグ -> 上端が固定
          newW = W0;
          newH = Math.max(minSize, H0 + localDy);
          deltaLocalX = 0;
          deltaLocalY = (newH - H0) / 2;
          break;

        case 'n': // 上中央ドラッグ -> 下端が固定
          newW = W0;
          newH = Math.max(minSize, H0 - localDy);
          deltaLocalX = 0;
          deltaLocalY = -(newH - H0) / 2;
          break;
      }

      // ローカル中心移動量をワールド座標へ回転
      const deltaWorldX = deltaLocalX * cosT - deltaLocalY * sinT;
      const deltaWorldY = deltaLocalX * sinT + deltaLocalY * cosT;

      this.currentResizeTransform.set(objId, {
        x: initState.x + deltaWorldX,
        y: initState.y + deltaWorldY,
        width: newW,
        height: newH
      });

    } else {
      // 複数選択・グループ全体の外接枠に対する対角・対面アンカー拡縮
      const box = this.resizeInitialBox;
      const minSize = 15;
      let newBoxW = box.width;
      let newBoxH = box.height;
      let anchorX = box.minX;
      let anchorY = box.minY;

      const isKeepAspect = e.shiftKey;

      switch (this.resizeHandleType) {
        case 'se': // 右下 -> 左上固定
          anchorX = box.minX;
          anchorY = box.minY;
          newBoxW = Math.max(minSize, box.width + dx);
          newBoxH = Math.max(minSize, box.height + dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'nw': // 左上 -> 右下固定
          anchorX = box.maxX;
          anchorY = box.maxY;
          newBoxW = Math.max(minSize, box.width - dx);
          newBoxH = Math.max(minSize, box.height - dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'ne': // 右上 -> 左下固定
          anchorX = box.minX;
          anchorY = box.maxY;
          newBoxW = Math.max(minSize, box.width + dx);
          newBoxH = Math.max(minSize, box.height - dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'sw': // 左下 -> 右上固定
          anchorX = box.maxX;
          anchorY = box.minY;
          newBoxW = Math.max(minSize, box.width - dx);
          newBoxH = Math.max(minSize, box.height + dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'e': // 右中央 -> 左端固定
          anchorX = box.minX;
          anchorY = null;
          newBoxW = Math.max(minSize, box.width + dx);
          newBoxH = box.height;
          break;

        case 'w': // 左中央 -> 右端固定
          anchorX = box.maxX;
          anchorY = null;
          newBoxW = Math.max(minSize, box.width - dx);
          newBoxH = box.height;
          break;

        case 's': // 下中央 -> 上端固定
          anchorX = null;
          anchorY = box.minY;
          newBoxW = box.width;
          newBoxH = Math.max(minSize, box.height + dy);
          break;

        case 'n': // 上中央 -> 下端固定
          anchorX = null;
          anchorY = box.maxY;
          newBoxW = box.width;
          newBoxH = Math.max(minSize, box.height - dy);
          break;
      }

      const scaleX = newBoxW / box.width;
      const scaleY = newBoxH / box.height;

      this.resizeInitialStates.forEach((initState, id) => {
        let newX = initState.x;
        let newY = initState.y;
        let newW = Math.max(minSize, initState.width * scaleX);
        let newH = Math.max(minSize, initState.height * scaleY);

        if (anchorX !== null) {
          newX = anchorX + (initState.x - anchorX) * scaleX;
        }
        if (anchorY !== null) {
          newY = anchorY + (initState.y - anchorY) * scaleY;
        }

        this.currentResizeTransform.set(id, {
          x: newX,
          y: newY,
          width: newW,
          height: newH
        });
      });
    }

    this.render();
  }

  endResize(e) {
    if (this.currentResizeTransform && this.currentResizeTransform.size > 0 && this.callbacks.onObjectsResized) {
      this.callbacks.onObjectsResized(this.currentResizeTransform);
    }
    this.currentResizeTransform = null;
    this.resizeInitialStates.clear();
    this.resizeInitialBox = null;
    this.mode = 'none';
    this.render();
  }

  // --- 3. アンテナ回転 (Rotate: グループ公転＋自転対応) ---
  startRotate(e) {
    this.mode = 'rotate';
    const box = this.calculateSelectionBoundingBox();
    if (!box) return;

    this.rotateCenter = { x: box.cx, y: box.cy };
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    this.rotateStartAngle = Math.atan2(pt.y - this.rotateCenter.y, pt.x - this.rotateCenter.x);

    this.rotateInitialStates = new Map();
    const objects = this.getCurrentStageObjects();
    this.state.selectedObjectIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        this.rotateInitialStates.set(id, {
          x: state.x,
          y: state.y,
          rotation: state.rotation || 0
        });
      }
    });

    e.preventDefault();
    e.stopPropagation();
  }

  updateRotate(e) {
    if (!this.rotateCenter) return;
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    const curAngle = Math.atan2(pt.y - this.rotateCenter.y, pt.x - this.rotateCenter.x);
    let deltaRad = curAngle - this.rotateStartAngle;
    let deltaDeg = Math.round((deltaRad * 180) / Math.PI);

    // Shiftキーで15度スナップ
    if (e.shiftKey) {
      deltaDeg = Math.round(deltaDeg / 15) * 15;
    }

    this.currentRotateDeltaDeg = deltaDeg;
    this.render();
  }

  endRotate(e) {
    if (this.currentRotateDeltaDeg !== undefined && this.callbacks.onObjectsRotated) {
      this.callbacks.onObjectsRotated(this.state.selectedObjectIds, this.currentRotateDeltaDeg, this.rotateCenter);
    }
    this.currentRotateDeltaDeg = 0;
    this.rotateCenter = null;
    this.rotateInitialStates = new Map();
    this.mode = 'none';
    this.render();
  }

  // --- 4. ラバーバンド範囲選択 ---
  startRubberBand(e) {
    this.mode = 'rubberband';
    this.rubberBandStart = this.getSVGPoint(e.clientX, e.clientY);
    this.rubberBandRect.setAttribute('x', this.rubberBandStart.x);
    this.rubberBandRect.setAttribute('y', this.rubberBandStart.y);
    this.rubberBandRect.setAttribute('width', 0);
    this.rubberBandRect.setAttribute('height', 0);
    this.rubberBandRect.style.display = 'block';
  }

  updateRubberBand(e) {
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    const x = Math.min(this.rubberBandStart.x, pt.x);
    const y = Math.min(this.rubberBandStart.y, pt.y);
    const w = Math.abs(pt.x - this.rubberBandStart.x);
    const h = Math.abs(pt.y - this.rubberBandStart.y);
    this.rubberBandRect.setAttribute('x', x);
    this.rubberBandRect.setAttribute('y', y);
    this.rubberBandRect.setAttribute('width', w);
    this.rubberBandRect.setAttribute('height', h);
  }

  endRubberBand(e) {
    this.rubberBandRect.style.display = 'none';
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    const rx1 = Math.min(this.rubberBandStart.x, pt.x);
    const ry1 = Math.min(this.rubberBandStart.y, pt.y);
    const rx2 = Math.max(this.rubberBandStart.x, pt.x);
    const ry2 = Math.max(this.rubberBandStart.y, pt.y);

    if (rx2 - rx1 > 5 && ry2 - ry1 > 5) {
      const objects = this.getCurrentStageObjects();
      const hits = [];
      objects.forEach(obj => {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        const halfW = state.width / 2;
        const halfH = state.height / 2;
        if (state.x + halfW >= rx1 && state.x - halfW <= rx2 &&
            state.y + halfH >= ry1 && state.y - halfH <= ry2) {
          hits.push(obj.id);
        }
      });
      if (this.callbacks.onSelectionChanged) {
        this.callbacks.onSelectionChanged(hits);
      }
    }
  }

  // 選択中オブジェクト（またはグループ）全体のバウンディングボックスを計算
  calculateSelectionBoundingBox() {
    const selectedIds = this.state.selectedObjectIds;
    if (selectedIds.length === 0) return null;

    const objects = this.getCurrentStageObjects();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    selectedIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        let state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        if (state.visible === false || (state.opacity !== undefined && state.opacity <= 0.001)) {
          return; // 登場前または消去後のオブジェクトはステージ選択枠を描画しない
        }
        if (this.mode === 'resize' && this.currentResizeTransform?.has(id)) {
          const trans = this.currentResizeTransform.get(id);
          state = { ...state, ...trans };
        }
        const halfW = state.width / 2;
        const halfH = state.height / 2;
        minX = Math.min(minX, state.x - halfW);
        maxX = Math.max(maxX, state.x + halfW);
        minY = Math.min(minY, state.y - halfH);
        maxY = Math.max(maxY, state.y + halfH);
      }
    });

    if (minX === Infinity) return null;

    const w = maxX - minX;
    const h = maxY - minY;
    return {
      minX, minY, maxX, maxY,
      width: w,
      height: h,
      cx: minX + w / 2,
      cy: minY + h / 2
    };
  }

  setDimensions(width, height) {
    this.width = width;
    this.height = height;
    if (this.svg) {
      this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }
    if (this.bgRect) {
      this.bgRect.setAttribute('width', width);
      this.bgRect.setAttribute('height', height);
    }
    if (this.bgGrid) {
      this.bgGrid.setAttribute('width', width);
      this.bgGrid.setAttribute('height', height);
    }
    if (this.bgImage) {
      this.bgImage.setAttribute('width', width);
      this.bgImage.setAttribute('height', height);
    }
    this.updateStageLayout();
    this.render();
  }

  // --- 再描画 ---
  render() {
    const stage = this.getCurrentStage();
    const objects = this.getCurrentStageObjects();
    const { currentTime, selectedObjectIds, onionSkinEnabled, motionPathEnabled, pathType } = this.state;

    // 0. 背景の更新（色または画像）と解像度・アスペクト比の動的反映
    if (stage) {
      const sw = stage.width || 800;
      const sh = stage.height || 450;
      if (this.width !== sw || this.height !== sh) {
        this.width = sw;
        this.height = sh;
        this.svg.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
        this.bgRect.setAttribute('width', sw);
        this.bgRect.setAttribute('height', sh);
        if (this.bgGrid) {
          this.bgGrid.setAttribute('width', sw);
          this.bgGrid.setAttribute('height', sh);
        }
        this.updateStageLayout();
      }
      if (this.bgGrid) {
        this.bgGrid.style.opacity = this.state.gridSnapEnabled !== false ? '1' : '0.32';
      }
      this.bgRect.setAttribute('fill', stage.backgroundColor || '#ffffff');
      if (stage.backgroundImage) {
        this.bgImage.setAttribute('href', stage.backgroundImage);
        this.bgImage.setAttribute('width', sw);
        this.bgImage.setAttribute('height', sh);
        this.bgImage.style.display = 'block';
      } else {
        this.bgImage.style.display = 'none';
      }
    }

    if (this.emptyHint) {
      this.emptyHint.style.display = objects.length === 0 ? 'flex' : 'none';
    }

    this.layerMotion.innerHTML = '';
    this.layerGhost.innerHTML = '';
    this.layerObjects.innerHTML = '';
    this.layerSelection.innerHTML = '';
    this.layerDrag.innerHTML = '';

    const delta = this.currentDelta || { dx: 0, dy: 0 };
        const rotateDeg = this.currentRotateDeltaDeg || 0;

    // 1. モーションパス
    if (motionPathEnabled) {
      selectedObjectIds.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (obj && obj.keyframes.length > 1) {
          this.renderMotionPath(obj, pathType);
        }
      });
    }

    // 2. オニオンスキン / ゴースト
    if (onionSkinEnabled) {
      const isDragging = this.mode === 'move' && this.activeGhosts.length > 0 && Math.hypot(delta.dx, delta.dy) > 3;
      if (isDragging) {
        const isMulti = this.activeGhosts.length > 1;
        // 個々の図形をゴースト描画（複数選択時は個別のテキストタグは非表示にしてスッキリ！）
        this.activeGhosts.forEach(g => {
          this.drawGhostInstance(this.layerGhost, g, isMulti ? null : '移動元', true);
        });

        // 複数選択・グループ移動時は、グループ全体に対して代表の「移動元」バッジを1つだけ表示
        if (isMulti) {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          this.activeGhosts.forEach(g => {
            const hw = g.width / 2;
            const hh = g.height / 2;
            minX = Math.min(minX, g.x - hw);
            maxX = Math.max(maxX, g.x + hw);
            minY = Math.min(minY, g.y - hh);
            maxY = Math.max(maxY, g.y + hh);
          });
          const sampleObj = objects.find(o => selectedObjectIds.includes(o.id) && o.groupId);
          const isSameGroup = sampleObj && selectedObjectIds.every(id => {
            const o = objects.find(x => x.id === id);
            return o && o.groupId === sampleObj.groupId;
          });
          const groupLabel = isSameGroup ? `${sampleObj.groupName} (移動元)` : `移動元 (${this.activeGhosts.length}個)`;
          this.drawGroupGhostBadge(this.layerGhost, (minX + maxX) / 2, minY - 10, groupLabel);
        }
      } else {
        selectedObjectIds.forEach(id => {
          const obj = objects.find(o => o.id === id);
          if (obj) this.renderStaticGhost(obj);
        });
      }
    }

    // 3. 各オブジェクト本体の描画 (最背面から最前面の順でSVGに追加)
    const renderOrder = [...objects].reverse();
    renderOrder.forEach(obj => {
      if (!obj.visible) return;
      let state = evaluateObjectAtTime(obj, currentTime, pathType);

      // 移動中
      if (this.mode === 'move' && selectedObjectIds.includes(obj.id)) {
        if (this.isCloneDrag) {
          // クローン元（オリジナル）を元の位置に薄く残して表示
          this.renderObject(obj, { ...state, opacity: (state.opacity || 1) * 0.7 });
          state.x += delta.dx;
          state.y += delta.dy;
        } else {
          state.x += delta.dx;
          state.y += delta.dy;
        }
      }
      // リサイズ中 (対角・対面アンカー拡縮をプレビューに反映)
      if (this.mode === 'resize' && this.currentResizeTransform?.has(obj.id)) {
        const trans = this.currentResizeTransform.get(obj.id);
        state.x = trans.x;
        state.y = trans.y;
        state.width = trans.width;
        state.height = trans.height;
      }
      // 回転中 (グループ公転＋自転対応)
      if (this.mode === 'rotate' && selectedObjectIds.includes(obj.id)) {
        if (this.rotateCenter && this.rotateInitialStates?.has(obj.id)) {
          const init = this.rotateInitialStates.get(obj.id);
          const rad = (rotateDeg * Math.PI) / 180;
          const dx = init.x - this.rotateCenter.x;
          const dy = init.y - this.rotateCenter.y;
          state.x = this.rotateCenter.x + dx * Math.cos(rad) - dy * Math.sin(rad);
          state.y = this.rotateCenter.y + dx * Math.sin(rad) + dy * Math.cos(rad);
          state.rotation = ((init.rotation || 0) + rotateDeg) % 360;
        } else {
          state.rotation = ((state.rotation || 0) + rotateDeg) % 360;
        }
      }

      this.renderObject(obj, state);
    });

    // 4. 選択枠 ＆ ハンドルの描画（グループ化対応でスッキリ！）
    this.renderUnifiedSelectionBox();

    // 5. ドラッグフィードバック（移動線や回転角度バッジ）
    if (this.mode === 'move' && this.activeGhosts.length > 0) {
      const isMulti = this.activeGhosts.length > 1;

      if (isMulti) {
        // 複数・グループ選択時は、グループ全体の中央から1本だけ代表の矢印線を描画！
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        this.activeGhosts.forEach(g => {
          minX = Math.min(minX, g.x);
          maxX = Math.max(maxX, g.x);
          minY = Math.min(minY, g.y);
          maxY = Math.max(maxY, g.y);
        });
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const dist = Math.hypot(delta.dx, delta.dy);

        if (dist > 4) {
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', cx);
          line.setAttribute('y1', cy);
          line.setAttribute('x2', cx + delta.dx);
          line.setAttribute('y2', cy + delta.dy);
          line.setAttribute('stroke', this.isCloneDrag ? '#a855f7' : '#60a5fa');
          line.setAttribute('stroke-width', '2.5');
          line.setAttribute('stroke-dasharray', '5,4');
          line.setAttribute('marker-end', 'url(#ghost-arrow)');
          this.layerDrag.appendChild(line);

          if (this.isCloneDrag) {
            const badge = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            badge.setAttribute('x', cx + delta.dx);
            badge.setAttribute('y', cy + delta.dy - 16);
            badge.setAttribute('fill', '#c084fc');
            badge.setAttribute('font-size', '11');
            badge.setAttribute('font-weight', 'bold');
            badge.setAttribute('text-anchor', 'middle');
            const sampleCloneObj = objects.find(o => selectedObjectIds.includes(o.id) && o.groupId);
            const isSameCloneGroup = sampleCloneObj && selectedObjectIds.every(id => {
              const o = objects.find(x => x.id === id);
              return o && o.groupId === sampleCloneObj.groupId;
            });
            badge.textContent = `+ 複製中 (${isSameCloneGroup ? sampleCloneObj.groupName : this.activeGhosts.length + '個'})`;
            this.layerDrag.appendChild(badge);
          }
        }
      } else {
        // 単一オブジェクト移動時はそのオブジェクトの矢印線を描画
        this.activeGhosts.forEach(g => {
          const x1 = g.x;
          const y1 = g.y;
          const x2 = g.x + delta.dx;
          const y2 = g.y + delta.dy;
          const dist = Math.hypot(delta.dx, delta.dy);

          if (dist > 4) {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', x1);
            line.setAttribute('y1', y1);
            line.setAttribute('x2', x2);
            line.setAttribute('y2', y2);
            line.setAttribute('stroke', this.isCloneDrag ? '#a855f7' : '#60a5fa');
            line.setAttribute('stroke-width', '2');
            line.setAttribute('stroke-dasharray', '4,4');
            line.setAttribute('marker-end', 'url(#ghost-arrow)');
            this.layerDrag.appendChild(line);

            if (this.isCloneDrag) {
              const badge = document.createElementNS('http://www.w3.org/2000/svg', 'text');
              badge.setAttribute('x', x2);
              badge.setAttribute('y', y2 - 12);
              badge.setAttribute('fill', '#c084fc');
              badge.setAttribute('font-size', '10');
              badge.setAttribute('font-weight', 'bold');
              badge.setAttribute('text-anchor', 'middle');
              badge.textContent = '+ 複製中';
              this.layerDrag.appendChild(badge);
            }
          }
        });
      }
    } else if (this.mode === 'rotate' && this.rotateCenter) {
      // 回転中の角度ビジュアル表示！
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badge.setAttribute('transform', `translate(${this.rotateCenter.x}, ${this.rotateCenter.y - 45})`);

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', '-40');
      rect.setAttribute('y', '-14');
      rect.setAttribute('width', '80');
      rect.setAttribute('height', '24');
      rect.setAttribute('rx', '5');
      rect.setAttribute('fill', 'rgba(15, 23, 42, 0.95)');
      rect.setAttribute('stroke', '#38bdf8');
      rect.setAttribute('stroke-width', '1.5');
      badge.appendChild(rect);

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', '0');
      text.setAttribute('y', '3');
      text.setAttribute('fill', '#38bdf8');
      text.setAttribute('font-size', '12');
      text.setAttribute('font-weight', 'bold');
      text.setAttribute('text-anchor', 'middle');
      text.textContent = `⟳ ${Math.round(rotateDeg)}°`;
      badge.appendChild(text);

      this.layerDrag.appendChild(badge);
    }

    // 6. スマートガイドライン（薄い赤色の点線：中央または周囲オブジェクトとの位置合わせ）
    if (this.mode === 'move' && this.activeSnapGuides) {
      const { x: gx, y: gy } = this.activeSnapGuides;
      if (gx !== null && gx !== undefined) {
        const lineX = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        lineX.setAttribute('x1', gx);
        lineX.setAttribute('y1', 0);
        lineX.setAttribute('x2', gx);
        lineX.setAttribute('y2', this.height);
        lineX.setAttribute('stroke', 'rgba(239, 68, 68, 0.72)');
        lineX.setAttribute('stroke-width', '1.5');
        lineX.setAttribute('stroke-dasharray', '5,4');
        this.layerDrag.appendChild(lineX);
      }
      if (gy !== null && gy !== undefined) {
        const lineY = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        lineY.setAttribute('x1', 0);
        lineY.setAttribute('y1', gy);
        lineY.setAttribute('x2', this.width);
        lineY.setAttribute('y2', gy);
        lineY.setAttribute('stroke', 'rgba(239, 68, 68, 0.72)');
        lineY.setAttribute('stroke-width', '1.5');
        lineY.setAttribute('stroke-dasharray', '5,4');
        this.layerDrag.appendChild(lineY);
      }
    }

    this.updateQuickBarPosition();

    // 7. パスライン描画プレビュー（直線 / ベジェ曲線 / フリーハンド）
    if (this.isDrawingMotionPath && this.pathDrawPoints && this.pathDrawPoints.length >= 1) {
      const pts = this.pathDrawPoints;
      if (this.pathDrawMode === 'bezier' && pts.length >= 2) {
        let pathD = `M ${pts[0].x} ${pts[0].y}`;
        if (pts.length === 2) {
          pathD += ` L ${pts[1].x} ${pts[1].y}`;
        } else {
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = i > 0 ? pts[i - 1] : { x: 2 * pts[i].x - pts[i + 1].x, y: 2 * pts[i].y - pts[i + 1].y };
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = i + 2 < pts.length ? pts[i + 2] : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
            const steps = 16;
            for (let s = 1; s <= steps; s++) {
              const t = s / steps;
              const cx = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
              const cy = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
              pathD += ` L ${cx} ${cy}`;
            }
          }
        }
        const curveEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        curveEl.setAttribute('d', pathD);
        curveEl.setAttribute('fill', 'none');
        curveEl.setAttribute('stroke', '#8b5cf6');
        curveEl.setAttribute('stroke-width', '3.5');
        curveEl.setAttribute('stroke-linecap', 'round');
        curveEl.setAttribute('stroke-dasharray', '6,4');
        this.layerDrag.appendChild(curveEl);
      } else if (pts.length >= 2) {
        const ptsAttr = pts.map(p => `${p.x},${p.y}`).join(' ');
        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        poly.setAttribute('points', ptsAttr);
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', '#2563eb');
        poly.setAttribute('stroke-width', '3.5');
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('stroke-linejoin', 'round');
        if (this.pathDrawMode !== 'line') poly.setAttribute('stroke-dasharray', '6,4');
        this.layerDrag.appendChild(poly);
      }

      const drawDots = (this.pathDrawMode === 'bezier') ? pts : [pts[0], pts[pts.length - 1]];
      drawDots.forEach((p, idx) => {
        if (!p) return;
        const isFirst = idx === 0;
        const isLast = idx === drawDots.length - 1 && drawDots.length > 1;
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', p.x);
        dot.setAttribute('cy', p.y);
        dot.setAttribute('r', this.pathDrawMode === 'bezier' ? '8' : '6');
        dot.setAttribute('fill', isFirst ? '#16a34a' : (isLast ? '#ef4444' : '#f59e0b'));
        dot.setAttribute('stroke', '#ffffff');
        dot.setAttribute('stroke-width', '2');
        this.layerDrag.appendChild(dot);
      });
    }
  }

  _snapLineEndpoint(p0, p1) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return p1;
    const angle = Math.atan2(dy, dx);
    const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    return {
      x: Math.round(p0.x + Math.cos(snapped) * dist),
      y: Math.round(p0.y + Math.sin(snapped) * dist)
    };
  }

  setPathDrawMode(mode) {
    if (mode !== 'line' && mode !== 'bezier' && mode !== 'freehand') return;
    this.pathDrawMode = mode;
    this.isPathPointerDown = false;
    this.pathDragPointIdx = -1;
    this.pathDrawPoints = [];
    this.updatePathDrawBannerUI();
    this.render();
  }

  updatePathDrawBannerUI() {
    const hintEl = document.getElementById('path-draw-hint');
    const undoBtn = document.getElementById('btn-path-undo-pt');
    const commitBtn = document.getElementById('btn-path-commit');
    document.querySelectorAll('#stage-path-draw-banner [data-path-draw-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-path-draw-mode') === this.pathDrawMode);
    });
    if (hintEl) {
      if (this.pathDrawMode === 'line') {
        hintEl.textContent = '始点から終点までドラッグして真っ直ぐ引いてね';
      } else if (this.pathDrawMode === 'bezier') {
        const cnt = this.pathDrawPoints.length;
        hintEl.textContent = cnt < 2
          ? `通る点をタップ (${cnt}点) → 2点以上で「✅ 決定」`
          : `${cnt}点をなめらか曲線でつなぎます（ドラッグで調整可）`;
      } else {
        hintEl.textContent = '始点から終点まで指やマウスでなぞってね（手ブレ自動補正）';
      }
    }
    if (undoBtn) {
      undoBtn.style.display = (this.pathDrawMode === 'bezier' && this.pathDrawPoints.length > 0) ? 'inline-flex' : 'none';
    }
    if (commitBtn) {
      commitBtn.style.display = (this.pathDrawMode === 'bezier') ? 'inline-flex' : 'none';
      commitBtn.disabled = this.pathDrawPoints.length < 2;
    }
  }

  undoLastPathPoint() {
    if (!this.isDrawingMotionPath || this.pathDrawMode !== 'bezier' || this.pathDrawPoints.length === 0) return;
    this.pathDrawPoints.pop();
    this.updatePathDrawBannerUI();
    this.render();
  }

  getPathDrawTiming() {
    const startSel = document.getElementById('path-draw-start-select');
    const durSel = document.getElementById('path-draw-dur-select');
    return {
      startMode: startSel?.value === 'current' ? 'current' : 'zero',
      durMode: durSel?.value || 'end'
    };
  }

  _finishPathDraw(mode, drawnPts) {
    const targetId = this.pathDrawTargetId;
    const timing = this.getPathDrawTiming();
    this.cancelPathDrawMode();
    this.callbacks?.onMotionPathDrawn?.(targetId, drawnPts, mode, timing);
  }

  commitPathDraw() {
    if (!this.isDrawingMotionPath || this.pathDrawPoints.length < 2) return;
    this._finishPathDraw(this.pathDrawMode, [...this.pathDrawPoints]);
  }

  startPathDrawMode(objId) {
    if (!objId) return;
    this.isDrawingMotionPath = true;
    this.isPathPointerDown = false;
    this.pathDragPointIdx = -1;
    this.pathDrawTargetId = objId;
    this.pathDrawPoints = [];
    this.mode = 'none';
    this.container?.classList.add('stage-drawing-path');

    const startSel = document.getElementById('path-draw-start-select');
    if (startSel) {
      const stageObj = (this.state.stages || []).find(s => s.id === this.state.currentStageId);
      const dur = Math.max(0.5, stageObj?.duration || 5.0);
      const curT = Math.max(0, Math.round((this.state.currentTime || 0) * 20) / 20);
      const curOpt = startSel.querySelector('option[value="current"]');
      const canStartCurrent = curT >= 0.05 && curT < dur - 0.15;
      if (curOpt) {
        curOpt.textContent = `今の時間 (${curT.toFixed(1)}秒) から`;
        curOpt.disabled = curT >= dur - 0.15;
      }
      startSel.value = canStartCurrent ? 'current' : 'zero';
    }

    const banner = document.getElementById('stage-path-draw-banner');
    if (banner) banner.style.display = 'flex';
    this.updatePathDrawBannerUI();
    this.render();
  }

  cancelPathDrawMode() {
    this.isDrawingMotionPath = false;
    this.isPathPointerDown = false;
    this.pathDragPointIdx = -1;
    this.pathDrawTargetId = null;
    this.pathDrawPoints = [];
    this.container?.classList.remove('stage-drawing-path');
    const banner = document.getElementById('stage-path-draw-banner');
    if (banner) banner.style.display = 'none';
    this.render();
  }

  // 選択中オブジェクトの「真下」にサブメニュー（#stage-quick-bar）を配置
  updateQuickBarPosition() {
    const quickBar = document.getElementById('stage-quick-bar');
    if (!quickBar || !this.svg) return;
    if (this.state.selectedObjectIds.length === 0 || this.state.isPlaying) return;

    const wrap = this.container?.closest('.stage-viewport-wrap');
    if (!wrap) return;

    const box = this.calculateSelectionBoundingBox();
    if (!box) return;

    const wrapRect = wrap.getBoundingClientRect();
    const svgRect = this.svg.getBoundingClientRect();
    if (wrapRect.width <= 0 || svgRect.width <= 0) return;

    const scaleX = svgRect.width / (this.width || 800);
    const scaleY = svgRect.height / (this.height || 450);

    const moveDx = this.mode === 'move' ? (this.currentDelta?.dx || 0) : 0;
    const moveDy = this.mode === 'move' ? (this.currentDelta?.dy || 0) : 0;

    const objCenterX = svgRect.left - wrapRect.left + (box.cx + moveDx) * scaleX;
    const objTopY = svgRect.top - wrapRect.top + (box.minY + moveDy) * scaleY;
    const objBottomY = svgRect.top - wrapRect.top + (box.maxY + moveDy) * scaleY;

    const barW = quickBar.offsetWidth || 260;
    const barH = quickBar.offsetHeight || 36;

    const clampedLeft = Math.max(8, Math.min(wrapRect.width - barW - 8, objCenterX - barW / 2));

    // 原則オブジェクトの真下に配置（画面下端のツールバーに重なるときだけ上側へ回避）
    const bottomReserve = 52;
    let topPos = objBottomY + 14;
    if (topPos + barH > wrapRect.height - bottomReserve) {
      const aboveTop = objTopY - barH - 28;
      if (aboveTop >= 8) {
        topPos = aboveTop;
      } else {
        topPos = Math.max(8, wrapRect.height - barH - bottomReserve);
      }
    }

    quickBar.style.left = `${Math.round(clampedLeft)}px`;
    quickBar.style.top = `${Math.round(topPos)}px`;
    quickBar.style.transform = 'none';
  }

  // 統合された選択枠 ＆ アンテナ回転ハンドル ＆ 拡縮ハンドル
  renderUnifiedSelectionBox() {
    const selectedIds = this.state.selectedObjectIds;
    if (selectedIds.length === 0) return;

    const objects = this.getCurrentStageObjects();
    const box = this.calculateSelectionBoundingBox();
    if (!box) return;

    const isGroup = selectedIds.length > 1;
    const g = this.layerSelection;

    // 単一オブジェクトの場合はオブジェクトの回転角を適用
    let rot = 0;
    if (!isGroup) {
      const obj = objects.find(o => o.id === selectedIds[0]);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        rot = (state.rotation || 0) + (this.currentRotateDeltaDeg || 0);
      }
    }

    const groupEl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const moveDx = (this.mode === 'move' ? (this.currentDelta?.dx || 0) : 0);
    const moveDy = (this.mode === 'move' ? (this.currentDelta?.dy || 0) : 0);
    groupEl.setAttribute('transform', `translate(${box.cx + moveDx}, ${box.cy + moveDy}) rotate(${rot})`);

    const halfW = box.width / 2 + 6;
    const halfH = box.height / 2 + 6;

    // 1. 外接矩形（グループなら紫、単一ならシアン）
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', -halfW);
    rect.setAttribute('y', -halfH);
    rect.setAttribute('width', halfW * 2);
    rect.setAttribute('height', halfH * 2);
    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', isGroup ? '#a855f7' : '#38bdf8');
    rect.setAttribute('stroke-width', '1.5');
    rect.setAttribute('stroke-dasharray', '4,3');
    rect.setAttribute('pointer-events', 'stroke');
    rect.setAttribute('data-selection-box', 'true');
    rect.style.cursor = 'move';
    groupEl.appendChild(rect);

    // グループまたは複数選択時は、枠上部にタイトルバッジを表示（例: 📁 グループ 1）
    if (isGroup) {
      const sampleObj = objects.find(o => selectedIds.includes(o.id) && o.groupId);
      const isSameGroup = sampleObj && selectedIds.every(id => {
        const o = objects.find(x => x.id === id);
        return o && o.groupId === sampleObj.groupId;
      });
      const label = isSameGroup ? `📁 ${sampleObj.groupName}` : `⧉ 複数選択 (${selectedIds.length}個)`;

      const badgeG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badgeG.setAttribute('class', 'selection-group-badge');
      badgeG.setAttribute('pointer-events', 'none');
      const badgeW = Math.max(76, label.length * 9.5 + 24);
      const badgeH = 20;
      // アンテナ（中央）や回転ノブと重ならないよう、選択枠の左上にスマート配置
      const badgeX = -halfW;
      const badgeY = -halfH - 26;

      const badgeRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      badgeRect.setAttribute('x', badgeX);
      badgeRect.setAttribute('y', badgeY);
      badgeRect.setAttribute('width', badgeW);
      badgeRect.setAttribute('height', badgeH);
      badgeRect.setAttribute('rx', '4');
      badgeRect.setAttribute('fill', isSameGroup ? 'rgba(88, 28, 135, 0.95)' : 'rgba(30, 41, 59, 0.95)');
      badgeRect.setAttribute('stroke', isSameGroup ? '#c084fc' : '#38bdf8');
      badgeRect.setAttribute('stroke-width', '1.2');
      badgeG.appendChild(badgeRect);

      const badgeText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      badgeText.setAttribute('x', badgeX + badgeW / 2);
      badgeText.setAttribute('y', badgeY + 14);
      badgeText.setAttribute('fill', isSameGroup ? '#f3e8ff' : '#bae6fd');
      badgeText.setAttribute('font-size', '11');
      badgeText.setAttribute('font-weight', 'bold');
      badgeText.setAttribute('text-anchor', 'middle');
      badgeText.setAttribute('font-family', 'sans-serif');
      badgeText.textContent = label;
      badgeG.appendChild(badgeText);

      groupEl.appendChild(badgeG);
    }

    // Ctrlキー複製ドラッグ中の「＋」マークバッジをオブジェクト右上に表示
    if (this.mode === 'move' && this.isCloneDrag) {
      const plusBadgeGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      plusBadgeGroup.setAttribute('class', 'clone-plus-badge');

      const bx = halfW + 4;
      const by = -halfH - 4;

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', bx);
      circle.setAttribute('cy', by);
      circle.setAttribute('r', '11');
      circle.setAttribute('fill', '#10b981'); // 鮮やかなエメラルドグリーン
      circle.setAttribute('stroke', '#ffffff');
      circle.setAttribute('stroke-width', '2');
      circle.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))';
      plusBadgeGroup.appendChild(circle);

      const plusText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      plusText.setAttribute('x', bx);
      plusText.setAttribute('y', by + 4.5);
      plusText.setAttribute('fill', '#ffffff');
      plusText.setAttribute('font-size', '15');
      plusText.setAttribute('font-weight', '900');
      plusText.setAttribute('text-anchor', 'middle');
      plusText.setAttribute('font-family', 'sans-serif');
      plusText.textContent = '+';
      plusBadgeGroup.appendChild(plusText);

      groupEl.appendChild(plusBadgeGroup);
    }

    // 2. アンテナ回転ハンドル（上辺中央から上へ伸びる線と●）
    const antennaStem = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    antennaStem.setAttribute('x1', 0);
    antennaStem.setAttribute('y1', -halfH);
    antennaStem.setAttribute('x2', 0);
    antennaStem.setAttribute('y2', -halfH - 24);
    antennaStem.setAttribute('stroke', isGroup ? '#a855f7' : '#38bdf8');
    antennaStem.setAttribute('stroke-width', '1.5');
    groupEl.appendChild(antennaStem);

    // 回転ハンドル円（●）＋ タッチ用拡大ヒットエリア
    const rotateHit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    rotateHit.setAttribute('cx', 0);
    rotateHit.setAttribute('cy', -halfH - 24);
    rotateHit.setAttribute('r', '18');
    rotateHit.setAttribute('fill', 'transparent');
    rotateHit.setAttribute('data-rotate-handle', 'true');
    rotateHit.style.cursor = 'grab';
    groupEl.appendChild(rotateHit);

    const rotateKnob = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    rotateKnob.setAttribute('cx', 0);
    rotateKnob.setAttribute('cy', -halfH - 24);
    rotateKnob.setAttribute('r', '7');
    rotateKnob.setAttribute('fill', '#0f172a');
    rotateKnob.setAttribute('stroke', isGroup ? '#c084fc' : '#38bdf8');
    rotateKnob.setAttribute('stroke-width', '2');
    rotateKnob.setAttribute('data-rotate-handle', 'true');
    rotateKnob.style.cursor = 'grab';
    groupEl.appendChild(rotateKnob);

    // 3. リサイズハンドル（四隅 ＆ 四辺中央 ＋ タッチ用透明ヒット領域）
    const handles = [
      { type: 'nw', x: -halfW, y: -halfH, cursor: 'nwse-resize' },
      { type: 'ne', x: halfW, y: -halfH, cursor: 'nesw-resize' },
      { type: 'se', x: halfW, y: halfH, cursor: 'nwse-resize' },
      { type: 'sw', x: -halfW, y: halfH, cursor: 'nesw-resize' },
      { type: 'n', x: 0, y: -halfH, cursor: 'ns-resize' },
      { type: 's', x: 0, y: halfH, cursor: 'ns-resize' },
      { type: 'w', x: -halfW, y: 0, cursor: 'ew-resize' },
      { type: 'e', x: halfW, y: 0, cursor: 'ew-resize' }
    ];

    handles.forEach(h => {
      const hitRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hitRect.setAttribute('x', h.x - 11);
      hitRect.setAttribute('y', h.y - 11);
      hitRect.setAttribute('width', '22');
      hitRect.setAttribute('height', '22');
      hitRect.setAttribute('fill', 'transparent');
      hitRect.setAttribute('data-resize-handle', h.type);
      hitRect.style.cursor = h.cursor;
      groupEl.appendChild(hitRect);

      const handleRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      handleRect.setAttribute('x', h.x - 4.5);
      handleRect.setAttribute('y', h.y - 4.5);
      handleRect.setAttribute('width', '9');
      handleRect.setAttribute('height', '9');
      handleRect.setAttribute('rx', '1.5');
      handleRect.setAttribute('fill', '#ffffff');
      handleRect.setAttribute('stroke', isGroup ? '#9333ea' : '#0284c7');
      handleRect.setAttribute('stroke-width', '1.5');
      handleRect.setAttribute('data-resize-handle', h.type);
      handleRect.style.cursor = h.cursor;
      groupEl.appendChild(handleRect);
    });

    g.appendChild(groupEl);
  }

  // モーションパス
  renderMotionPath(obj, pathType) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (kfs.length < 2) return;

    const g = this.layerMotion;

    let pathD = `M ${kfs[0].x} ${kfs[0].y}`;
    if (pathType === 'bezier' && kfs.length >= 3) {
      const totalSteps = 40;
      for (let i = 0; i < kfs.length - 1; i++) {
        const p0 = i > 0 ? kfs[i - 1] : { x: 2 * kfs[i].x - kfs[i + 1].x, y: 2 * kfs[i].y - kfs[i + 1].y };
        const p1 = kfs[i];
        const p2 = kfs[i + 1];
        const p3 = i + 2 < kfs.length ? kfs[i + 2] : { x: 2 * kfs[i + 1].x - kfs[i].x, y: 2 * kfs[i + 1].y - kfs[i].y };

        for (let s = 1; s <= totalSteps; s++) {
          const t = s / totalSteps;
          const cx = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
          const cy = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
          pathD += ` L ${cx} ${cy}`;
        }
      }
    } else {
      for (let i = 1; i < kfs.length; i++) pathD += ` L ${kfs[i].x} ${kfs[i].y}`;
    }

    // 表示用パスライン
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', pathType === 'bezier' ? '#a78bfa' : 'rgba(167, 139, 250, 0.7)');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-dasharray', '4,4');
    g.appendChild(path);

    // 表示用パスライン
    path.setAttribute('class', 'motion-path-line');
    path.setAttribute('data-motion-path-obj-id', obj.id);

    // 軌跡上のダブルクリック用太線ヒット判定エリア（クリックしやすくする）
    const hitPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hitPath.setAttribute('d', pathD);
    hitPath.setAttribute('fill', 'none');
    hitPath.setAttribute('stroke', 'transparent');
    hitPath.setAttribute('stroke-width', '24');
    hitPath.setAttribute('class', 'motion-path-line');
    hitPath.setAttribute('data-motion-path-obj-id', obj.id);
    hitPath.style.cursor = 'crosshair';
    hitPath.style.pointerEvents = 'stroke';
    hitPath.setAttribute('title', 'ダブルクリックで軌跡上にキーフレームを追加');

    hitPath.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    g.appendChild(hitPath);

    // 軌跡上のキーフレームポイント（丸 ○）＋ タッチ用拡大ヒットエリア
    kfs.forEach(kf => {
      const hitCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      hitCircle.setAttribute('cx', kf.x);
      hitCircle.setAttribute('cy', kf.y);
      hitCircle.setAttribute('r', '16');
      hitCircle.setAttribute('fill', 'transparent');
      hitCircle.style.cursor = 'grab';
      hitCircle.style.pointerEvents = 'all';
      hitCircle.setAttribute('class', 'motion-path-kf-point');
      hitCircle.setAttribute('data-obj-id', obj.id);
      hitCircle.setAttribute('data-kf-id', kf.id);
      hitCircle.setAttribute('data-time', kf.time);

      const isSelectedKf = this.state.selectedKeyframeId === kf.id;
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', kf.x);
      circle.setAttribute('cy', kf.y);
      circle.setAttribute('r', isSelectedKf ? '9.5' : '7.5');
      circle.setAttribute('fill', isSelectedKf ? '#f59e0b' : '#a78bfa');
      circle.setAttribute('stroke', '#ffffff');
      circle.setAttribute('stroke-width', '2');
      circle.style.pointerEvents = 'none';

      hitCircle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();
        this.startKeyframePointDrag(e, obj.id, kf.id);
      });

      hitCircle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });

      g.appendChild(circle);
      g.appendChild(hitCircle);
    });
  }

  // 軌跡上のクリック点 (clickX, clickY) から最も近い時刻 (time) を高精度に算出
  findPathTimeAtPoint(obj, clickX, clickY, pathType) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (kfs.length < 2) {
      const stage = this.state.stages.find(s => s.id === this.state.currentStageId);
      const stageDuration = stage ? stage.duration : 5.0;
      if (this.state.currentTime > (kfs[0]?.time || 0) + 0.1) {
        return Math.round(this.state.currentTime * 20) / 20;
      }
      return Math.min(stageDuration, Math.round(((kfs[0]?.time || 0) + 1.0) * 20) / 20);
    }

    let bestTime = kfs[0].time;
    let minDistSq = Infinity;
    const stepsPerSegment = 50;

    for (let i = 0; i < kfs.length - 1; i++) {
      const p1 = kfs[i];
      const p2 = kfs[i + 1];
      const dur = p2.time - p1.time;
      if (dur <= 0) continue;

      if (pathType === 'bezier' && kfs.length >= 3) {
        const p0 = i > 0 ? kfs[i - 1] : { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
        const p3 = i + 2 < kfs.length ? kfs[i + 2] : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };

        for (let s = 0; s <= stepsPerSegment; s++) {
          const t = s / stepsPerSegment;
          const cx = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
          const cy = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
          const distSq = (cx - clickX) ** 2 + (cy - clickY) ** 2;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            bestTime = p1.time + dur * t;
          }
        }
      } else {
        for (let s = 0; s <= stepsPerSegment; s++) {
          const t = s / stepsPerSegment;
          const cx = p1.x + (p2.x - p1.x) * t;
          const cy = p1.y + (p2.y - p1.y) * t;
          const distSq = (cx - clickX) ** 2 + (cy - clickY) ** 2;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            bestTime = p1.time + dur * t;
          }
        }
      }
    }

    return Math.round(bestTime * 100) / 100;
  }

  // 静止時オニオンスキン
  renderStaticGhost(obj) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    const currentTime = this.state.currentTime;
    let prevKf = null;

    for (let i = 0; i < kfs.length; i++) {
      if (kfs[i].time < currentTime) prevKf = kfs[i];
    }

    if (prevKf) {
      const cur = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
      const dist = Math.hypot(prevKf.x - cur.x, prevKf.y - cur.y);
      if (dist > 8) {
        this.drawGhostInstance(this.layerGhost, {
          x: prevKf.x,
          y: prevKf.y,
          width: prevKf.width,
          height: prevKf.height,
          rotation: prevKf.rotation,
          fillColor: prevKf.fillColor || obj.fillColor,
          strokeColor: prevKf.strokeColor || obj.strokeColor,
          strokeWidth: prevKf.strokeWidth ?? obj.strokeWidth,
          shape: prevKf.shape || obj.type,
          type: obj.type,
          text: prevKf.text || obj.text,
          fontSize: prevKf.fontSize || obj.fontSize,
          imageUrl: obj.imageUrl
        }, this.state.selectedObjectIds.length <= 1 ? `前フレーム (${prevKf.time.toFixed(1)}s)` : null, false);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', prevKf.x);
        line.setAttribute('y1', prevKf.y);
        line.setAttribute('x2', cur.x);
        line.setAttribute('y2', cur.y);
        line.setAttribute('stroke', '#38bdf8');
        line.setAttribute('stroke-width', '1.8');
        line.setAttribute('stroke-dasharray', '4,4');
        line.setAttribute('marker-end', 'url(#static-ghost-arrow)');
        line.setAttribute('opacity', '0.6');
        this.layerGhost.appendChild(line);
      }
    }
  }

  // ゴースト描画
  drawGhostInstance(container, data, labelText, isOriginalSource = false) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('transform', `translate(${data.x}, ${data.y}) rotate(${data.rotation || 0})`);
    group.setAttribute('opacity', isOriginalSource ? '0.45' : '0.28');
    group.setAttribute('pointer-events', 'none');

    if (data.type === SHAPE_TYPES.TEXT) {
      this.renderSvgTextContent(group, data, data.text || 'テキスト', 1);
    } else if (data.type === SHAPE_TYPES.IMAGE && data.imageUrl) {
      const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      img.setAttribute('href', data.imageUrl);
      img.setAttribute('x', -data.width / 2);
      img.setAttribute('y', -data.height / 2);
      img.setAttribute('width', data.width);
      img.setAttribute('height', data.height);
      img.setAttribute('filter', 'grayscale(60%)');
      group.appendChild(img);
    } else {
      let pathD = data.points ? pointsToSvgPath(data.points, data.width, data.height) : getShapeSvgPath(data.shape || SHAPE_TYPES.RECT, data.width, data.height);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pathD);
      path.setAttribute('fill', data.fillColor || '#3b82f6');
      path.setAttribute('stroke', data.strokeColor || '#60a5fa');
      path.setAttribute('stroke-width', data.strokeWidth || 2);
      path.setAttribute('stroke-dasharray', '4,4');
      group.appendChild(path);
    }

    if (labelText) {
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badge.setAttribute('transform', `translate(0, ${-data.height / 2 - 10})`);
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', '-50');
      rect.setAttribute('y', '-12');
      rect.setAttribute('width', '100');
      rect.setAttribute('height', '18');
      rect.setAttribute('rx', '4');
      rect.setAttribute('fill', 'rgba(15, 23, 42, 0.9)');
      rect.setAttribute('stroke', '#60a5fa');
      rect.setAttribute('stroke-width', '1');
      badge.appendChild(rect);

      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', '0');
      t.setAttribute('y', '1');
      t.setAttribute('fill', '#93c5fd');
      t.setAttribute('font-size', '9.5');
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-weight', '500');
      t.textContent = labelText;
      badge.appendChild(t);
      group.appendChild(badge);
    }

    container.appendChild(group);
  }

  // 複数・グループ用の一括ゴーストバッジ
  drawGroupGhostBadge(container, x, y, labelText) {
    const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    badge.setAttribute('transform', `translate(${x}, ${y})`);
    badge.setAttribute('pointer-events', 'none');

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '-65');
    rect.setAttribute('y', '-12');
    rect.setAttribute('width', '130');
    rect.setAttribute('height', '20');
    rect.setAttribute('rx', '4');
    rect.setAttribute('fill', 'rgba(15, 23, 42, 0.95)');
    rect.setAttribute('stroke', '#c084fc');
    rect.setAttribute('stroke-width', '1.2');
    badge.appendChild(rect);

    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', '0');
    t.setAttribute('y', '2');
    t.setAttribute('fill', '#e9d5ff');
    t.setAttribute('font-size', '10');
    t.setAttribute('font-weight', 'bold');
    t.setAttribute('text-anchor', 'middle');
    t.textContent = labelText;
    badge.appendChild(t);

    container.appendChild(badge);
  }

  // SVGテキスト描画（複数行・枠自動折り返し・水平＆垂直揃え対応）
  renderSvgTextContent(container, state, textStr, opacity = 1) {
    const fontSize = state.fontSize || 24;
    const rawText = (textStr !== undefined && textStr !== null) ? textStr : (state.text || 'テキスト');
    const boxWidth = Math.max(state.width || 180, 40);
    const boxHeight = Math.max(state.height || 60, 30);
    const padX = 8;
    const padY = 6;
    const maxWidth = Math.max(20, boxWidth - padX * 2);

    const textAlign = state.textAlign || 'center'; // 'left' | 'center' | 'right'
    const verticalAlign = state.verticalAlign || 'middle'; // 'top' | 'middle' | 'bottom'

    const fontFamily = state.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
    const lines = wrapTextLines(rawText, fontSize, maxWidth, fontFamily, 'bold');
    const lineHeight = Math.round(fontSize * 1.28);
    const lineCount = Math.max(1, lines.length);

    // 水平アンカー & X 座標
    let textAnchor = 'middle';
    let lineX = 0;
    if (textAlign === 'left') {
      textAnchor = 'start';
      lineX = -boxWidth / 2 + padX;
    } else if (textAlign === 'right') {
      textAnchor = 'end';
      lineX = boxWidth / 2 - padX;
    } else {
      textAnchor = 'middle';
      lineX = 0;
    }

    // 垂直開始 Y 座標 (dominant-baseline="central")
    let startY = 0;
    if (verticalAlign === 'top') {
      startY = -boxHeight / 2 + padY + lineHeight / 2;
    } else if (verticalAlign === 'bottom') {
      startY = boxHeight / 2 - padY - lineHeight / 2 - (lineCount - 1) * lineHeight;
    } else {
      startY = -((lineCount - 1) * lineHeight) / 2;
    }

    const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    textEl.setAttribute('dominant-baseline', 'central');
    textEl.setAttribute('text-anchor', textAnchor);
    textEl.setAttribute('fill', state.fillColor || '#ffffff');
    textEl.setAttribute('stroke', state.strokeColor || '#ffffff');
    textEl.setAttribute('stroke-width', state.strokeWidth > 0 ? (state.strokeWidth * 0.5) : 0);
    textEl.setAttribute('font-size', fontSize);
    textEl.setAttribute('font-weight', 'bold');
    textEl.setAttribute('font-family', fontFamily);
    textEl.setAttribute('opacity', opacity);

    lines.forEach((lineText, idx) => {
      const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      tspan.textContent = lineText || ' ';
      tspan.setAttribute('x', lineX);
      tspan.setAttribute('y', startY + idx * lineHeight);
      tspan.setAttribute('dominant-baseline', 'central');
      tspan.setAttribute('text-anchor', textAnchor);
      textEl.appendChild(tspan);
    });

    container.appendChild(textEl);
    return textEl;
  }

  // 単一オブジェクト描画
  renderObject(obj, state) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('data-obj-id', obj.id);
    let transformStr = `translate(${state.x}, ${state.y}) rotate(${state.rotation || 0})`;
    if (state.skewX || state.skewY) {
      transformStr += ` skewX(${state.skewX || 0}) skewY(${state.skewY || 0})`;
    }
    group.setAttribute('transform', transformStr);
    group.setAttribute('opacity', state.opacity);
    if (state.visible === false || (state.opacity !== undefined && state.opacity <= 0.001)) {
      group.setAttribute('display', 'none');
      group.style.pointerEvents = 'none';
    }
    group.style.cursor = obj.locked ? 'not-allowed' : 'move';

    if (obj.type === SHAPE_TYPES.TEXT) {
      // 1. 当たり判定 ＆ テキストボックス背景・枠矩形
      const boxW = Math.max(state.width || 160, 40);
      const boxH = Math.max(state.height || 48, 30);
      const hasBoxBg = state.textBgColor && state.textBgColor !== 'transparent' && state.textBgColor !== 'none';
      const hasBoxBorder = (state.textBorderWidth || 0) > 0 && state.textBorderColor && state.textBorderColor !== 'transparent' && state.textBorderColor !== 'none';
      const hitRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hitRect.setAttribute('x', -boxW / 2);
      hitRect.setAttribute('y', -boxH / 2);
      hitRect.setAttribute('width', boxW);
      hitRect.setAttribute('height', boxH);
      hitRect.setAttribute('rx', '8');
      hitRect.setAttribute('ry', '8');
      hitRect.setAttribute('fill', hasBoxBg ? state.textBgColor : 'rgba(0, 0, 0, 0.001)');
      hitRect.setAttribute('stroke', hasBoxBorder ? state.textBorderColor : 'none');
      hitRect.setAttribute('stroke-width', hasBoxBorder ? state.textBorderWidth : 0);
      hitRect.setAttribute('pointer-events', 'all');
      hitRect.style.cursor = obj.locked ? 'not-allowed' : 'move';
      group.appendChild(hitRect);

      // 2. テキスト描画（複数行・自動折り返し・揃え・クロスフェード対応）
      if (state.textCrossfade && state.textCrossfade.textA !== state.textCrossfade.textB) {
        if (state.textCrossfade.opacityA > 0.005) {
          this.renderSvgTextContent(group, state, state.textCrossfade.textA, state.textCrossfade.opacityA);
        }
        if (state.textCrossfade.opacityB > 0.005) {
          this.renderSvgTextContent(group, state, state.textCrossfade.textB, state.textCrossfade.opacityB);
        }
      } else {
        this.renderSvgTextContent(group, state, state.text, 1);
      }
    } else if (obj.type === SHAPE_TYPES.IMAGE && obj.imageUrl) {
      const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      img.setAttribute('href', obj.imageUrl);
      img.setAttribute('x', -state.width / 2);
      img.setAttribute('y', -state.height / 2);
      img.setAttribute('width', state.width);
      img.setAttribute('height', state.height);
      img.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      group.appendChild(img);
    } else {
      let pathD = state.points ? pointsToSvgPath(state.points, state.width, state.height) : getShapeSvgPath(state.shape || obj.type, state.width, state.height);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pathD);
      path.setAttribute('fill', state.fillColor);
      path.setAttribute('stroke', state.strokeColor);
      path.setAttribute('stroke-width', state.strokeWidth);
      path.setAttribute('stroke-linejoin', 'round');
      group.appendChild(path);
    }

    this.layerObjects.appendChild(group);
  }
}
