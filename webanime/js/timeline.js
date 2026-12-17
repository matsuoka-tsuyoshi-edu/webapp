// js/timeline.js - 横長高解像度タイムラインUIコンポーネント（タッチ・長押し・モバイル幅対応）
export class Timeline {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks;

    this.isScrubbing = false;
    this.isDraggingKf = false;
    this.draggedKfData = null;
    this.expandedGroups = new Set();
    this.longPressTimer = null;

    this.trackHeight = 34;
    this.headerWidth = this.computeHeaderWidth();

    this.initDOM();
    this.setupEventListeners();
  }

  computeHeaderWidth() {
    if (typeof window !== 'undefined') {
      if (window.innerWidth <= 600) return 132;
      if (window.innerWidth <= 960) return 152;
    }
    return 180;
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="timeline-root horizontal-layout">
        <!-- ルーラー部 -->
        <div class="timeline-header-row">
          <div class="timeline-corner" id="timeline-corner" style="width: ${this.headerWidth}px;">
            <span>パーツと重なり</span>
            <span class="track-count" id="track-count-badge">0</span>
          </div>
          <div class="timeline-ruler-container" id="ruler-container">
            <canvas id="ruler-canvas" height="28"></canvas>
            <div class="playhead-handle" id="playhead-handle">
              <div class="playhead-head"></div>
            </div>
          </div>
        </div>

        <!-- トラック一覧 -->
        <div class="timeline-body" id="timeline-body">
          <div class="timeline-tracks-header" id="tracks-header" style="width: ${this.headerWidth}px;">
            <div class="empty-tracks-msg" id="empty-tracks-msg">
              パーツを置くと、ここに<br>タイムラインが出るよ
            </div>
          </div>

          <div class="timeline-tracks-content allow-scroll-y" id="tracks-content">
            <div class="timeline-grid-bg" id="timeline-grid-bg"></div>
            <div class="tracks-container" id="tracks-container"></div>
            <div class="playhead-line" id="playhead-line"></div>
          </div>
        </div>
      </div>
    `;

    this.timelineCorner = this.container.querySelector('#timeline-corner');
    this.rulerContainer = this.container.querySelector('#ruler-container');
    this.rulerCanvas = this.container.querySelector('#ruler-canvas');
    this.tracksHeader = this.container.querySelector('#tracks-header');
    this.tracksContent = this.container.querySelector('#tracks-content');
    this.tracksContainer = this.container.querySelector('#tracks-container');
    this.playheadHandle = this.container.querySelector('#playhead-handle');
    this.playheadLine = this.container.querySelector('#playhead-line');
    this.emptyMsg = this.container.querySelector('#empty-tracks-msg');
    this.trackCountBadge = this.container.querySelector('#track-count-badge');

    const existingMenu = document.getElementById('timeline-context-menu');
    if (!existingMenu) {
      const menuDiv = document.createElement('div');
      menuDiv.id = 'timeline-context-menu';
      menuDiv.className = 'context-menu';
      menuDiv.style.cssText = 'display:none; position:fixed; z-index:10000;';
      menuDiv.innerHTML = `
        <div class="context-menu-item" data-action="kf-add">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
          </svg>
          <span id="timeline-menu-add-label">ここに動きの目印を追加</span>
        </div>
        <div class="context-menu-item danger" data-action="kf-delete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
          <span>この目印をけす</span>
        </div>
        <div class="context-menu-divider"></div>
        <div class="context-menu-item" data-action="kf-fade-in">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
          </svg>
          <span>✨ じわっと登場を追加 (0.5秒)</span>
        </div>
        <div class="context-menu-item" data-action="kf-fade-out">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
          </svg>
          <span>💨 じわっと消えるを追加 (0.5秒)</span>
        </div>
      `;
      document.body.appendChild(menuDiv);
    }
  }

  getCurrentStage() {
    return this.state.stages.find(s => s.id === this.state.currentStageId) || this.state.stages[0];
  }

  setupEventListeners() {
    window.addEventListener('resize', () => {
      this.headerWidth = this.computeHeaderWidth();
      if (this.timelineCorner) this.timelineCorner.style.width = `${this.headerWidth}px`;
      if (this.tracksHeader) this.tracksHeader.style.width = `${this.headerWidth}px`;
      this.resizeCanvas();
      this.render();
    });

    this.handleKfMove = (e) => {
      if (this.isDraggingKf) {
        this.updateKeyframeDragFromEvent(e);
      }
    };

    this.handleKfUp = (e) => {
      if (this.isDraggingKf) {
        this.endKeyframeDrag(e);
      }
    };

    const handlePointerMove = (e) => {
      if (this.isScrubbing) {
        this.updateScrubFromEvent(e);
      }
    };

    const handlePointerUp = () => {
      if (this.isScrubbing) {
        this.isScrubbing = false;
      }
      clearTimeout(this.longPressTimer);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };

    const handleRulerPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      this.isScrubbing = true;
      this.updateScrubFromEvent(e);
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    };

    this.rulerContainer.addEventListener('pointerdown', handleRulerPointerDown);

    let lastTlClickTime = 0;
    let lastTlClickPos = { x: 0, y: 0 };
    let lastHandledAddKfTime = 0;

    const triggerTimelineAddKeyframe = (e) => {
      if (e.target.closest('.keyframe-marker') || e.target.closest('.btn-track-action') || e.target.closest('.context-menu')) return;

      const now = Date.now();
      if (now - lastHandledAddKfTime < 500) return;
      lastHandledAddKfTime = now;

      const trackRow = e.target.closest ? e.target.closest('[data-track-obj-id]') : null;
      let objId = trackRow ? trackRow.getAttribute('data-track-obj-id') : null;
      if (!objId) {
        const stage = this.getCurrentStage();
        if (stage && stage.objects.length > 0) {
          objId = (this.state.selectedObjectIds && this.state.selectedObjectIds[0]) || stage.objects[0].id;
        }
      }
      if (!objId) return;

      const rect = this.tracksContent.getBoundingClientRect();
      const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
      const stage = this.getCurrentStage();
      const duration = stage ? stage.duration : 5.0;
      const time = Math.max(0, Math.min(duration, Math.round(this.pixelsToTime(relativeX) * 20) / 20));

      this.callbacks.onAddKeyframeRequested?.(objId, time);
    };

    this.tracksContent.addEventListener('dblclick', (e) => {
      triggerTimelineAddKeyframe(e);
    });

    this.tracksContent.addEventListener('pointerup', (e) => {
      clearTimeout(this.longPressTimer);
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('.keyframe-marker') || e.target.closest('.btn-track-action') || e.target.closest('.context-menu')) return;
      const now = Date.now();
      const dt = now - lastTlClickTime;
      const dx = Math.abs(e.clientX - lastTlClickPos.x);
      const dy = Math.abs(e.clientY - lastTlClickPos.y);

      if (dt >= 30 && dt <= 450 && dx <= 18 && dy <= 18) {
        lastTlClickTime = 0;
        triggerTimelineAddKeyframe(e);
      } else {
        lastTlClickTime = now;
        lastTlClickPos = { x: e.clientX, y: e.clientY };
      }
    });

    this.tracksContent.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('.keyframe-marker') || e.target.closest('.btn-track-action') || e.target.closest('.context-menu')) return;

      // タッチ長押しでタイムラインメニュー表示
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        const trackRow = e.target.closest('.track-content-row');
        const objId = trackRow ? trackRow.getAttribute('data-track-obj-id') : this.state.selectedObjectIds[0];
        if (objId) {
          const rect = this.tracksContent.getBoundingClientRect();
          const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
          const time = Math.round(this.pixelsToTime(relativeX) * 20) / 20;
          clearTimeout(this.longPressTimer);
          this.longPressTimer = setTimeout(() => {
            this.isScrubbing = false;
            this.showTimelineContextMenu(e, objId, null, time);
          }, 550);
        }
      }

      this.isScrubbing = true;
      this.updateScrubFromEvent(e);
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    });

    this.tracksContent.addEventListener('pointermove', () => {
      clearTimeout(this.longPressTimer);
    });

    this.tracksContent.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const marker = e.target.closest('.keyframe-marker');
      if (marker) {
        const objId = marker.getAttribute('data-obj-id');
        const kfId = marker.getAttribute('data-kf-id');
        const stage = this.getCurrentStage();
        const obj = stage ? stage.objects.find(o => o.id === objId) : null;
        const kf = obj ? obj.keyframes.find(k => k.id === kfId) : null;
        if (obj && kf) {
          this.showTimelineContextMenu(e, obj.id, kf.id, kf.time);
          return;
        }
      }

      const trackRow = e.target.closest('.track-content-row');
      let objId = trackRow ? trackRow.getAttribute('data-track-obj-id') : null;
      if (!objId && this.state.selectedObjectIds.length > 0) {
        objId = this.state.selectedObjectIds[0];
      }

      if (objId) {
        const rect = this.tracksContent.getBoundingClientRect();
        const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
        const time = Math.round(this.pixelsToTime(relativeX) * 20) / 20;
        this.showTimelineContextMenu(e, objId, null, time);
      }
    });

    this.tracksContent.addEventListener('scroll', () => {
      this.rulerContainer.scrollLeft = this.tracksContent.scrollLeft;
      this.tracksHeader.scrollTop = this.tracksContent.scrollTop;
    });
    this.tracksHeader.addEventListener('scroll', () => {
      this.tracksContent.scrollTop = this.tracksHeader.scrollTop;
    });

    this.setupContextMenu();
  }

  resizeCanvas() {
    const rect = this.rulerContainer.getBoundingClientRect();
    const width = Math.max(rect.width, 100);
    const dpr = window.devicePixelRatio || 1;
    this.rulerCanvas.width = width * dpr;
    this.rulerCanvas.height = 28 * dpr;
    this.rulerCanvas.style.width = `${width}px`;
    this.rulerCanvas.style.height = `28px`;

    const ctx = this.rulerCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  timeToPixels(time) {
    const stage = this.getCurrentStage();
    const duration = stage ? stage.duration : 5;
    const contentWidth = this.tracksContent.clientWidth || 600;
    return (time / duration) * (contentWidth - 28) + 14;
  }

  pixelsToTime(px) {
    const stage = this.getCurrentStage();
    const duration = stage ? stage.duration : 5;
    const contentWidth = this.tracksContent.clientWidth || 600;
    const clampedPx = Math.max(14, Math.min(contentWidth - 14, px));
    const time = ((clampedPx - 14) / Math.max(1, contentWidth - 28)) * duration;
    return Math.round(time * 20) / 20;
  }

  updateScrubFromEvent(e) {
    const rect = this.tracksContent.getBoundingClientRect();
    const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
    const time = this.pixelsToTime(relativeX);
    if (this.callbacks.onSeek) {
      this.callbacks.onSeek(time);
    }
  }

  drawRuler() {
    const canvas = this.rulerCanvas;
    const ctx = canvas.getContext('2d');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const stage = this.getCurrentStage();
    const duration = stage ? stage.duration : 5;

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = isLight ? '#eef2f6' : '#151722';
    ctx.fillRect(0, 0, width, height);

    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';

    const step = 0.5;
    const subStep = 0.1;

    for (let t = 0; t <= duration + 0.001; t += subStep) {
      const x = this.timeToPixels(t);
      const isSecond = Math.abs(t % 1.0) < 0.01;
      const isMajor = Math.abs(t % step) < 0.01;

      if (isSecond) {
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x, height - 12);
        ctx.stroke();

        ctx.fillStyle = isLight ? '#0f172a' : '#e2e8f0';
        ctx.textAlign = t < 0.05 ? 'left' : 'center';
        ctx.fillText(`${t.toFixed(0)}秒`, t < 0.05 ? x + 5 : x, height - 14);
        ctx.textAlign = 'center';
      } else if (isMajor) {
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.3)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x, height - 8);
        ctx.stroke();
      } else {
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x, height - 4);
        ctx.stroke();
      }
    }
  }

  toggleGroup(groupId) {
    if (this.expandedGroups.has(groupId)) {
      this.expandedGroups.delete(groupId);
    } else {
      this.expandedGroups.add(groupId);
    }
    this.render();
  }

  buildTrackList(objects) {
    const tracks = [];
    const processedGroupIds = new Set();

    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      if (obj.groupId) {
        if (!processedGroupIds.has(obj.groupId)) {
          processedGroupIds.add(obj.groupId);
          const members = objects.filter(o => o.groupId === obj.groupId);
          tracks.push({
            type: 'group',
            groupId: obj.groupId,
            groupName: obj.groupName || 'グループ',
            members: members
          });
        }
      } else {
        tracks.push({
          type: 'object',
          object: obj
        });
      }
    }
    return tracks;
  }

  getObjectIconSvg(obj) {
    switch (obj.type) {
      case 'circle':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#10b981'}"><circle cx="12" cy="12" r="10"/></svg>`;
      case 'triangle':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#f59e0b'}"><polygon points="12,2 22,20 2,20"/></svg>`;
      case 'star':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#ec4899'}"><polygon points="12,2 15,9 22,9 17,14 19,21 12,17 5,21 7,14 2,9 9,9"/></svg>`;
      case 'arrow':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${obj.fillColor || '#38bdf8'}" stroke-width="3"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`;
      case 'burst':
        return `<span style="font-size:11px;">💥</span>`;
      case 'cross':
        return `<span style="font-size:11px; font-weight:bold; color:${obj.fillColor || '#ef4444'};">✕</span>`;
      case 'text':
        return `<span style="font-size:11px; font-weight:bold; color:${obj.fillColor || '#fff'};">T</span>`;
      case 'image':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${obj.fillColor || '#fff'}" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`;
      default:
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#3b82f6'}"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`;
    }
  }

  render() {
    this.headerWidth = this.computeHeaderWidth();
    if (this.timelineCorner) this.timelineCorner.style.width = `${this.headerWidth}px`;
    if (this.tracksHeader) this.tracksHeader.style.width = `${this.headerWidth}px`;

    this.resizeCanvas();
    this.drawRuler();

    const stage = this.getCurrentStage();
    const objects = stage ? stage.objects : [];
    const currentTime = this.state.currentTime;

    const playheadPx = this.timeToPixels(currentTime);
    this.playheadHandle.style.transform = `translateX(${playheadPx}px)`;
    this.playheadLine.style.transform = `translateX(${playheadPx}px)`;

    const trackList = this.buildTrackList(objects);
    this.trackCountBadge.textContent = `${objects.length}個`;

    if (objects.length === 0) {
      this.emptyMsg.style.display = 'block';
      this.tracksHeader.innerHTML = '';
      this.tracksHeader.appendChild(this.emptyMsg);
      this.tracksContainer.innerHTML = '';
      return;
    }
    this.emptyMsg.style.display = 'none';

    if (!this.isDraggingKf) {
      this.renderTracksHeader(trackList);
      this.renderTracksContent(trackList);
    }
  }

  renderTracksHeader(trackList) {
    const { selectedObjectIds } = this.state;
    this.tracksHeader.innerHTML = '';

    trackList.forEach(track => {
      if (track.type === 'object') {
        const obj = track.object;
        const isSelected = selectedObjectIds.includes(obj.id);
        const row = document.createElement('div');
        row.className = `track-header-row ${isSelected ? 'selected' : ''}`;
        row.style.height = `${this.trackHeight}px`;

        const iconSvg = this.getObjectIconSvg(obj);

        row.innerHTML = `
          <div class="track-header-info">
            <span class="track-type-icon">${iconSvg}</span>
            <span class="track-name" title="${obj.name}">${obj.name}</span>
          </div>
          <div class="track-actions">
            <button type="button" class="btn-track-action order-btn" data-action="layer-up" title="前へ (上へ)">▲</button>
            <button type="button" class="btn-track-action order-btn" data-action="layer-down" title="後ろへ (下へ)">▼</button>
            <button type="button" class="btn-track-action add-kf-btn" data-action="add-kf" title="いまの時間に目印を追加">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="12 2 22 12 12 22 2 12"/>
              </svg>
            </button>
            <button type="button" class="btn-track-action ${obj.visible ? 'active' : ''}" data-action="toggle-visible" title="${obj.visible ? 'かくす' : '表示する'}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${obj.visible ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'}
              </svg>
            </button>
            <button type="button" class="btn-track-action danger" data-action="delete" title="このパーツをけす">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        `;

        row.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-action]');
          if (btn) {
            const action = btn.getAttribute('data-action');
            if (action === 'layer-up' && this.callbacks.onMoveLayerUp) {
              this.callbacks.onMoveLayerUp(obj.id);
            } else if (action === 'layer-down' && this.callbacks.onMoveLayerDown) {
              this.callbacks.onMoveLayerDown(obj.id);
            } else if (action === 'toggle-visible' && this.callbacks.onToggleVisible) {
              this.callbacks.onToggleVisible(obj.id);
            } else if (action === 'add-kf' && this.callbacks.onAddKeyframe) {
              this.callbacks.onAddKeyframe(obj.id);
            } else if (action === 'delete' && this.callbacks.onDeleteObject) {
              this.callbacks.onDeleteObject(obj.id);
            }
            return;
          }

          if (this.callbacks.onSelectionChanged) {
            if (e.shiftKey || this.state.touchMultiSelect) {
              const cur = this.state.selectedObjectIds;
              const next = cur.includes(obj.id) ? cur.filter(id => id !== obj.id) : [...cur, obj.id];
              this.callbacks.onSelectionChanged(next);
            } else {
              this.callbacks.onSelectionChanged([obj.id]);
            }
          }
        });

        this.tracksHeader.appendChild(row);

      } else if (track.type === 'group') {
        const isExpanded = this.expandedGroups.has(track.groupId);
        const memberIds = track.members.map(m => m.id);
        const selectedCount = memberIds.filter(id => selectedObjectIds.includes(id)).length;
        const isAllSelected = selectedCount === memberIds.length && memberIds.length > 0;
        const isPartiallySelected = selectedCount > 0 && !isAllSelected;
        const allVisible = track.members.every(m => m.visible);

        const groupRow = document.createElement('div');
        groupRow.className = `track-header-row group-header ${isAllSelected ? 'selected' : (isPartiallySelected ? 'partially-selected' : '')}`;
        groupRow.style.height = `${this.trackHeight}px`;

        groupRow.innerHTML = `
          <div class="track-header-info group-info">
            <button type="button" class="btn-group-toggle" data-action="toggle-collapse" title="${isExpanded ? 'グループを閉じる' : 'グループを開く'}">
              <span class="toggle-arrow">${isExpanded ? '▼' : '▶'}</span>
            </button>
            <span class="track-group-icon">📁</span>
            <span class="track-name group-name" title="${track.groupName}">${track.groupName}</span>
            <span class="group-count">(${track.members.length})</span>
          </div>
          <div class="track-actions group-actions">
            <button type="button" class="btn-track-action order-btn" data-action="group-layer-up" title="グループを前へ">▲</button>
            <button type="button" class="btn-track-action order-btn" data-action="group-layer-down" title="グループを後ろへ">▼</button>
            <button type="button" class="btn-track-action ${allVisible ? 'active' : ''}" data-action="toggle-group-visible" title="${allVisible ? 'グループをかくす' : 'グループを表示'}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${allVisible ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'}
              </svg>
            </button>
            <button type="button" class="btn-track-action" data-action="ungroup" title="グループをわける">
              <span style="font-size:11px;">⧈</span>
            </button>
            <button type="button" class="btn-track-action danger" data-action="delete-group" title="グループをけす">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        `;

        groupRow.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-action]');
          if (btn) {
            const action = btn.getAttribute('data-action');
            if (action === 'toggle-collapse') {
              this.toggleGroup(track.groupId);
            } else if (action === 'group-layer-up' && this.callbacks.onMoveGroupLayerUp) {
              this.callbacks.onMoveGroupLayerUp(track.groupId);
            } else if (action === 'group-layer-down' && this.callbacks.onMoveGroupLayerDown) {
              this.callbacks.onMoveGroupLayerDown(track.groupId);
            } else if (action === 'toggle-group-visible' && this.callbacks.onToggleGroupVisible) {
              this.callbacks.onToggleGroupVisible(track.groupId);
            } else if (action === 'ungroup' && this.callbacks.onUngroup) {
              this.callbacks.onUngroup(track.groupId);
            } else if (action === 'delete-group' && this.callbacks.onDeleteGroup) {
              this.callbacks.onDeleteGroup(track.groupId);
            }
            return;
          }

          if (this.callbacks.onSelectionChanged) {
            if (e.shiftKey || this.state.touchMultiSelect) {
              if (isAllSelected) {
                const next = selectedObjectIds.filter(id => !memberIds.includes(id));
                this.callbacks.onSelectionChanged(next);
              } else {
                const next = Array.from(new Set([...selectedObjectIds, ...memberIds]));
                this.callbacks.onSelectionChanged(next);
              }
            } else {
              this.callbacks.onSelectionChanged(memberIds);
            }
          }
        });

        groupRow.addEventListener('dblclick', (e) => {
          if (!e.target.closest('[data-action]')) {
            this.toggleGroup(track.groupId);
          }
        });

        this.tracksHeader.appendChild(groupRow);

        if (isExpanded) {
          track.members.forEach((childObj) => {
            const isChildSelected = selectedObjectIds.includes(childObj.id);
            const childRow = document.createElement('div');
            childRow.className = `track-header-row group-child ${isChildSelected ? 'selected' : ''}`;
            childRow.style.height = `${this.trackHeight}px`;

            const iconSvg = this.getObjectIconSvg(childObj);

            childRow.innerHTML = `
              <div class="track-header-info group-child-info">
                <span class="group-tree-line">└</span>
                <span class="track-type-icon">${iconSvg}</span>
                <span class="track-name" title="${childObj.name}">${childObj.name}</span>
              </div>
              <div class="track-actions">
                <button type="button" class="btn-track-action order-btn" data-action="layer-up" title="前へ">▲</button>
                <button type="button" class="btn-track-action order-btn" data-action="layer-down" title="後ろへ">▼</button>
                <button type="button" class="btn-track-action add-kf-btn" data-action="add-kf" title="目印を追加">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="12 2 22 12 12 22 2 12"/>
                  </svg>
                </button>
                <button type="button" class="btn-track-action ${childObj.visible ? 'active' : ''}" data-action="toggle-visible" title="${childObj.visible ? 'かくす' : '表示'}">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    ${childObj.visible ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'}
                  </svg>
                </button>
                <button type="button" class="btn-track-action danger" data-action="delete" title="けす">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                  </svg>
                </button>
              </div>
            `;

            childRow.addEventListener('click', (e) => {
              const btn = e.target.closest('[data-action]');
              if (btn) {
                const action = btn.getAttribute('data-action');
                if (action === 'layer-up' && this.callbacks.onMoveLayerUp) {
                  this.callbacks.onMoveLayerUp(childObj.id);
                } else if (action === 'layer-down' && this.callbacks.onMoveLayerDown) {
                  this.callbacks.onMoveLayerDown(childObj.id);
                } else if (action === 'toggle-visible' && this.callbacks.onToggleVisible) {
                  this.callbacks.onToggleVisible(childObj.id);
                } else if (action === 'add-kf' && this.callbacks.onAddKeyframe) {
                  this.callbacks.onAddKeyframe(childObj.id);
                } else if (action === 'delete' && this.callbacks.onDeleteObject) {
                  this.callbacks.onDeleteObject(childObj.id);
                }
                return;
              }

              if (this.callbacks.onSelectionChanged) {
                if (e.shiftKey || this.state.touchMultiSelect) {
                  const cur = this.state.selectedObjectIds;
                  const next = cur.includes(childObj.id) ? cur.filter(id => id !== childObj.id) : [...cur, childObj.id];
                  this.callbacks.onSelectionChanged(next);
                } else {
                  this.callbacks.onSelectionChanged([childObj.id]);
                }
              }
            });

            this.tracksHeader.appendChild(childRow);
          });
        }
      }
    });
  }

  createTrackMarkers(trackRow, obj, selectedKeyframeId) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);

    if (kfs.length > 1) {
      for (let i = 0; i < kfs.length - 1; i++) {
        const startX = this.timeToPixels(kfs[i].time);
        const endX = this.timeToPixels(kfs[i + 1].time);
        const bar = document.createElement('div');
        bar.className = 'tween-bar';
        bar.style.left = `${startX}px`;
        bar.style.width = `${Math.max(0, endX - startX)}px`;
        bar.title = 'ダブルタップ・ダブルクリックで動きの目印を追加';
        trackRow.appendChild(bar);
      }
    }

    kfs.forEach(kf => {
      const kfX = this.timeToPixels(kf.time);
      const marker = document.createElement('div');
      const isKfSelected = selectedKeyframeId === kf.id;
      marker.className = `keyframe-marker ${isKfSelected ? 'selected' : ''}`;
      marker.style.left = `${kfX}px`;
      marker.setAttribute('data-obj-id', obj.id);
      marker.setAttribute('data-kf-id', kf.id);
      marker.title = `${kf.time.toFixed(2)}秒 (${Math.round(kf.x)}, ${Math.round(kf.y)})`;
      marker.innerHTML = `<div class="diamond-shape"></div>`;

      marker.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          clearTimeout(this.longPressTimer);
          this.longPressTimer = setTimeout(() => {
            if (this.draggedKfData && !this.draggedKfData.hasMoved) {
              this.endKeyframeDrag(e);
              this.showTimelineContextMenu(e, obj.id, kf.id, kf.time);
            }
          }, 550);
        }
        this.startKeyframeDrag(obj.id, kf.id, marker, e);
      });

      marker.addEventListener('contextmenu', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.showTimelineContextMenu(e, obj.id, kf.id, kf.time);
      });

      trackRow.appendChild(marker);
    });
  }

  renderTracksContent(trackList) {
    const { selectedObjectIds, selectedKeyframeId } = this.state;
    this.tracksContainer.innerHTML = '';

    trackList.forEach(track => {
      if (track.type === 'object') {
        const obj = track.object;
        const isSelected = selectedObjectIds.includes(obj.id);
        const trackRow = document.createElement('div');
        trackRow.className = `track-content-row ${isSelected ? 'selected' : ''}`;
        trackRow.style.height = `${this.trackHeight}px`;
        trackRow.setAttribute('data-track-obj-id', obj.id);

        this.createTrackMarkers(trackRow, obj, selectedKeyframeId);
        this.tracksContainer.appendChild(trackRow);

      } else if (track.type === 'group') {
        const isExpanded = this.expandedGroups.has(track.groupId);
        const memberIds = track.members.map(m => m.id);
        const isAllSelected = memberIds.every(id => selectedObjectIds.includes(id)) && memberIds.length > 0;

        const groupRow = document.createElement('div');
        groupRow.className = `track-content-row group-content-row ${isAllSelected ? 'selected' : ''}`;
        groupRow.style.height = `${this.trackHeight}px`;

        const timesSet = new Set();
        track.members.forEach(m => {
          (m.keyframes || []).forEach(kf => {
            timesSet.add(Math.round(kf.time * 20) / 20);
          });
        });
        const sortedTimes = Array.from(timesSet).sort((a, b) => a - b);

        if (sortedTimes.length > 1) {
          const startX = this.timeToPixels(sortedTimes[0]);
          const endX = this.timeToPixels(sortedTimes[sortedTimes.length - 1]);
          const bar = document.createElement('div');
          bar.className = 'tween-bar group-tween-bar';
          bar.style.left = `${startX}px`;
          bar.style.width = `${Math.max(0, endX - startX)}px`;
          groupRow.appendChild(bar);
        }

        sortedTimes.forEach(time => {
          const kfX = this.timeToPixels(time);
          const marker = document.createElement('div');
          marker.className = 'keyframe-marker group-keyframe-marker';
          marker.style.left = `${kfX}px`;
          marker.title = `${time.toFixed(2)}秒 (グループの目印)`;
          marker.innerHTML = `<div class="diamond-shape group-diamond"></div>`;

          marker.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            if (this.callbacks.onSeek) {
              this.callbacks.onSeek(time);
            }
          });

          groupRow.appendChild(marker);
        });

        this.tracksContainer.appendChild(groupRow);

        if (isExpanded) {
          track.members.forEach(childObj => {
            const isChildSelected = selectedObjectIds.includes(childObj.id);
            const childRow = document.createElement('div');
            childRow.className = `track-content-row group-child-content ${isChildSelected ? 'selected' : ''}`;
            childRow.style.height = `${this.trackHeight}px`;
            childRow.setAttribute('data-track-obj-id', childObj.id);

            this.createTrackMarkers(childRow, childObj, selectedKeyframeId);
            this.tracksContainer.appendChild(childRow);
          });
        }
      }
    });
  }

  startKeyframeDrag(objId, kfId, markerEl, e) {
    this.isDraggingKf = true;

    let minTime = 0;
    const stage = this.getCurrentStage();
    let maxTime = stage ? stage.duration : 5;
    const obj = stage ? stage.objects.find(o => o.id === objId) : null;
    let kfTime = 0;
    if (obj && obj.keyframes && obj.keyframes.length > 1) {
      const sortedKfs = [...obj.keyframes].sort((a, b) => a.time - b.time);
      const curIdx = sortedKfs.findIndex(k => k.id === kfId);
      if (curIdx !== -1) {
        kfTime = sortedKfs[curIdx].time;
        if (curIdx > 0) {
          minTime = Math.round((sortedKfs[curIdx - 1].time + 0.05) * 20) / 20;
        }
        if (curIdx < sortedKfs.length - 1) {
          maxTime = Math.round((sortedKfs[curIdx + 1].time - 0.05) * 20) / 20;
        }
      }
    } else if (obj && obj.keyframes && obj.keyframes.length === 1) {
      kfTime = obj.keyframes[0].time;
    }

    this.draggedKfData = {
      objId,
      kfId,
      markerEl,
      pointerId: e ? e.pointerId : undefined,
      startX: e ? e.clientX : 0,
      origTime: kfTime,
      minTime,
      maxTime,
      hasMoved: false
    };

    this.tracksContainer.querySelectorAll('.keyframe-marker.selected').forEach(m => m.classList.remove('selected'));
    if (markerEl) markerEl.classList.add('selected');
    this.state.selectedKeyframeId = kfId;
    this.state.selectedObjectIds = [objId];

    if (markerEl && markerEl.setPointerCapture && e && e.pointerId !== undefined) {
      try { markerEl.setPointerCapture(e.pointerId); } catch (err) {}
    }

    window.addEventListener('pointermove', this.handleKfMove, { passive: false });
    window.addEventListener('pointerup', this.handleKfUp, { passive: false });
    window.addEventListener('pointercancel', this.handleKfUp, { passive: false });

    if (e && e.preventDefault) e.preventDefault();
  }

  updateKeyframeDragFromEvent(e) {
    if (!this.isDraggingKf || !this.draggedKfData) return;
    if (e && e.preventDefault) e.preventDefault();

    if (Math.abs(e.clientX - this.draggedKfData.startX) > 4) {
      clearTimeout(this.longPressTimer);
    }

    const rect = this.tracksContent.getBoundingClientRect();
    const clientX = e ? e.clientX : 0;
    const relativeX = clientX - rect.left + this.tracksContent.scrollLeft;
    const rawTime = this.pixelsToTime(relativeX);

    const { minTime, maxTime, objId, kfId, markerEl } = this.draggedKfData;
    let clampedTime = rawTime;
    if (minTime <= maxTime) {
      clampedTime = Math.max(minTime, Math.min(maxTime, rawTime));
      clampedTime = Math.round(clampedTime * 20) / 20;
    } else {
      clampedTime = this.draggedKfData.origTime;
    }

    const stage = this.getCurrentStage();
    const obj = stage ? stage.objects.find(o => o.id === objId) : null;
    const kf = obj ? obj.keyframes.find(k => k.id === kfId) : null;
    if (!kf) return;

    if (Math.abs(kf.time - clampedTime) > 0.001) {
      this.draggedKfData.hasMoved = true;
      kf.time = clampedTime;

      if (markerEl) {
        markerEl.style.left = `${this.timeToPixels(clampedTime)}px`;
        markerEl.title = `${clampedTime.toFixed(2)}秒 (${Math.round(kf.x)}, ${Math.round(kf.y)})`;
      }

      const trackRow = markerEl ? markerEl.closest('.track-content-row') : null;
      if (trackRow) {
        const sortedKfs = [...obj.keyframes].sort((a, b) => a.time - b.time);
        const bars = trackRow.querySelectorAll('.tween-bar');
        if (bars.length === sortedKfs.length - 1) {
          for (let i = 0; i < sortedKfs.length - 1; i++) {
            const startX = this.timeToPixels(sortedKfs[i].time);
            const endX = this.timeToPixels(sortedKfs[i + 1].time);
            bars[i].style.left = `${startX}px`;
            bars[i].style.width = `${Math.max(0, endX - startX)}px`;
          }
        }
      }

      this.state.currentTime = clampedTime;
      const playheadPx = this.timeToPixels(clampedTime);
      this.playheadHandle.style.transform = `translateX(${playheadPx}px)`;
      this.playheadLine.style.transform = `translateX(${playheadPx}px)`;
      this.drawRuler();

      if (this.callbacks.onSeekLive) {
        this.callbacks.onSeekLive(clampedTime);
      }
    }
  }

  endKeyframeDrag() {
    clearTimeout(this.longPressTimer);
    if (!this.isDraggingKf) return;
    window.removeEventListener('pointermove', this.handleKfMove);
    window.removeEventListener('pointerup', this.handleKfUp);
    window.removeEventListener('pointercancel', this.handleKfUp);

    const data = this.draggedKfData;
    if (data && data.markerEl && data.pointerId !== undefined) {
      try { data.markerEl.releasePointerCapture(data.pointerId); } catch (err) {}
    }

    this.isDraggingKf = false;
    this.draggedKfData = null;

    if (data && data.hasMoved) {
      const stage = this.getCurrentStage();
      const obj = stage ? stage.objects.find(o => o.id === data.objId) : null;
      if (obj) obj.keyframes.sort((a, b) => a.time - b.time);

      if (this.callbacks.onKeyframeDragEnd) {
        this.callbacks.onKeyframeDragEnd(data.objId, data.kfId);
      }
    } else if (data) {
      if (this.callbacks.onKeyframeSelected) {
        this.callbacks.onKeyframeSelected(data.objId, data.kfId);
      }
    }
  }

  setupContextMenu() {
    this.contextMenu = document.getElementById('timeline-context-menu');
    if (!this.contextMenu) return;

    this.contextMenuTarget = null;

    window.addEventListener('pointerdown', (e) => {
      if (this.contextMenu && !this.contextMenu.contains(e.target)) {
        this.hideContextMenu();
      }
    });

    this.contextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item || item.classList.contains('disabled')) return;
      const action = item.getAttribute('data-action');
      const target = this.contextMenuTarget;
      this.hideContextMenu();
      if (!target) return;

      if (action === 'kf-add' && this.callbacks.onKeyframeAddAtTime) {
        this.callbacks.onKeyframeAddAtTime(target.objId, target.time);
      } else if (action === 'kf-delete' && this.callbacks.onKeyframeDelete && target.kfId) {
        this.callbacks.onKeyframeDelete(target.objId, target.kfId);
      } else if (action === 'kf-fade-in' && this.callbacks.onAddFadeIn) {
        this.callbacks.onAddFadeIn(target.objId);
      } else if (action === 'kf-fade-out' && this.callbacks.onAddFadeOut) {
        this.callbacks.onAddFadeOut(target.objId);
      }
    });
  }

  showTimelineContextMenu(e, objId, kfId, time) {
    if (!this.contextMenu) return;
    this.contextMenuTarget = { objId, kfId, time };

    const addItem = this.contextMenu.querySelector('[data-action="kf-add"]');
    const deleteItem = this.contextMenu.querySelector('[data-action="kf-delete"]');
    const addLabel = document.getElementById('timeline-menu-add-label');

    if (kfId) {
      if (addItem) addItem.style.display = 'none';
      if (deleteItem) deleteItem.style.display = 'flex';
    } else {
      if (addItem) {
        addItem.style.display = 'flex';
        if (addLabel) addLabel.textContent = `ここに動きの目印を追加 (${time.toFixed(2)}秒)`;
      }
      if (deleteItem) deleteItem.style.display = 'none';
    }

    this.contextMenu.style.display = 'block';
    const menuW = this.contextMenu.offsetWidth || 230;
    const menuH = this.contextMenu.offsetHeight || 160;
    let x = e.clientX;
    let y = e.clientY;
    if (x + menuW > window.innerWidth) x = window.innerWidth - menuW - 10;
    if (y + menuH > window.innerHeight) y = window.innerHeight - menuH - 10;
    this.contextMenu.style.left = `${Math.max(10, x)}px`;
    this.contextMenu.style.top = `${Math.max(10, y)}px`;
  }

  hideContextMenu() {
    if (this.contextMenu) {
      this.contextMenu.style.display = 'none';
      this.contextMenuTarget = null;
    }
  }
}
