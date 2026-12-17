with open('js/stage.js', 'r', encoding='utf-8') as f:
    text = f.read()

# 1. Update pointerup double-click block (around line 640)
target_pointerup = """      // マウスでのダブルクリック検知（30ms〜450msの間隔・移動15px以内）
      if (dt > 30 && dt < 450 && dist < 15) {
        let targetObjEl = e.target.closest ? e.target.closest('[data-obj-id]') : null;
        let objId = targetObjEl ? targetObjEl.getAttribute('data-obj-id') : null;
        let obj = objId ? this.getCurrentStageObjects().find(o => o.id === objId) : null;

        if (!obj && this.state.selectedObjectIds.length === 1) {
          const selObj = this.getCurrentStageObjects().find(o => o.id === this.state.selectedObjectIds[0]);
          if (selObj && selObj.type === SHAPE_TYPES.TEXT) {
            obj = selObj;
            objId = selObj.id;
            targetObjEl = this.layerObjects.querySelector(`[data-obj-id="${objId}"]`);
          }
        }

        if (!obj) {
          const pt = this.getSVGPoint(e.clientX, e.clientY);
          const textObjs = this.getCurrentStageObjects().filter(o => o.type === SHAPE_TYPES.TEXT && !o.locked);
          for (let i = textObjs.length - 1; i >= 0; i--) {
            const to = textObjs[i];
            const st = evaluateObjectAtTime(to, this.state.currentTime, this.state.pathType);
            const hw = Math.max(st.width || 120, 60) / 2;
            const hh = Math.max(st.height || 40, (st.fontSize || 24) * 1.5) / 2;
            if (pt.x >= st.x - hw && pt.x <= st.x + hw && pt.y >= st.y - hh && pt.y <= st.y + hh) {
              obj = to;
              objId = to.id;
              targetObjEl = this.layerObjects.querySelector(`[data-obj-id="${objId}"]`);
              break;
            }
          }
        }

        if (obj && obj.type === SHAPE_TYPES.TEXT) {
          this.startInlineTextEdit(obj, targetObjEl);
        }
      }"""

repl_pointerup = """      // マウスでのダブルクリック検知（30ms〜450msの間隔・移動15px以内）
      if (dt > 30 && dt < 450 && dist < 15) {
        // 1. 軌跡上のキーフレーム丸ポイント（○）をダブルクリックした場合：そのキーフレームを選択・編集
        const kfPointEl = e.target.closest ? e.target.closest('.motion-path-kf-point') : null;
        if (kfPointEl) {
          const kfObjId = kfPointEl.getAttribute('data-obj-id');
          const kfId = kfPointEl.getAttribute('data-kf-id');
          const kfTime = parseFloat(kfPointEl.getAttribute('data-time'));
          if (kfObjId && kfId) {
            (this.callbacks?.onSelectKeyframePoint || this.onSelectKeyframePoint)?.(kfObjId, kfId, kfTime);
            return;
          }
        }

        // 2. テキストオブジェクトがダブルクリックされた場合：インライン直接テキスト編集
        let targetObjEl = e.target.closest ? e.target.closest('[data-obj-id]') : null;
        let objId = targetObjEl ? targetObjEl.getAttribute('data-obj-id') : null;
        let obj = objId ? this.getCurrentStageObjects().find(o => o.id === objId) : null;

        if (!obj && this.state.selectedObjectIds.length === 1) {
          const selObj = this.getCurrentStageObjects().find(o => o.id === this.state.selectedObjectIds[0]);
          if (selObj && selObj.type === SHAPE_TYPES.TEXT) {
            obj = selObj;
            objId = selObj.id;
            targetObjEl = this.layerObjects.querySelector(`[data-obj-id="${objId}"]`);
          }
        }

        if (!obj) {
          const pt = this.getSVGPoint(e.clientX, e.clientY);
          const textObjs = this.getCurrentStageObjects().filter(o => o.type === SHAPE_TYPES.TEXT && !o.locked);
          for (let i = textObjs.length - 1; i >= 0; i--) {
            const to = textObjs[i];
            const st = evaluateObjectAtTime(to, this.state.currentTime, this.state.pathType);
            const hw = Math.max(st.width || 120, 60) / 2;
            const hh = Math.max(st.height || 40, (st.fontSize || 24) * 1.5) / 2;
            if (pt.x >= st.x - hw && pt.x <= st.x + hw && pt.y >= st.y - hh && pt.y <= st.y + hh) {
              obj = to;
              objId = to.id;
              targetObjEl = this.layerObjects.querySelector(`[data-obj-id="${objId}"]`);
              break;
            }
          }
        }

        if (obj && obj.type === SHAPE_TYPES.TEXT) {
          this.startInlineTextEdit(obj, targetObjEl);
          return;
        }

        // 3. 軌跡のキーフレーム（○）以外をダブルクリックした場合：
        // 選択中オブジェクト（または軌跡）の指定位置に新しいキーフレームをダイレクト挿入！
        const activeObjId = objId || (this.state.selectedObjectIds.length > 0 ? this.state.selectedObjectIds[0] : null);
        const activeObj = activeObjId ? this.getCurrentStageObjects().find(o => o.id === activeObjId) : null;
        if (activeObj && !activeObj.locked && activeObj.keyframes && activeObj.keyframes.length >= 1) {
          const pt = this.getSVGPoint(e.clientX, e.clientY);
          const bestTime = this.findPathTimeAtPoint(activeObj, pt.x, pt.y, this.state.pathType);
          (this.callbacks?.onAddKeyframeOnPath || this.onAddKeyframeOnPath)?.(activeObj.id, bestTime, pt.x, pt.y);
          return;
        }
      }"""

# 2. Update renderMotionPath circle attributes
target_circle = """    kfs.forEach(kf => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', kf.x);
      circle.setAttribute('cy', kf.y);
      circle.setAttribute('r', '6');
      circle.setAttribute('fill', '#a78bfa');
      circle.setAttribute('stroke', '#ffffff');
      circle.setAttribute('stroke-width', '1.8');
      circle.style.cursor = 'pointer';
      circle.style.pointerEvents = 'all';
      circle.setAttribute('class', 'motion-path-kf-point');
      circle.setAttribute('title', `${kf.time.toFixed(2)}秒のキーフレームを編集 (ダブルクリック)`);"""

repl_circle = """    kfs.forEach(kf => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', kf.x);
      circle.setAttribute('cy', kf.y);
      circle.setAttribute('r', '6');
      circle.setAttribute('fill', '#a78bfa');
      circle.setAttribute('stroke', '#ffffff');
      circle.setAttribute('stroke-width', '1.8');
      circle.style.cursor = 'pointer';
      circle.style.pointerEvents = 'all';
      circle.setAttribute('class', 'motion-path-kf-point');
      circle.setAttribute('data-obj-id', obj.id);
      circle.setAttribute('data-kf-id', kf.id);
      circle.setAttribute('data-time', kf.time);
      circle.setAttribute('title', `${kf.time.toFixed(2)}秒のキーフレームを編集 (ダブルクリック)`);"""

# 3. Update findPathTimeAtPoint for single keyframe safe handling
target_find_time = """  findPathTimeAtPoint(obj, clickX, clickY, pathType) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (kfs.length < 2) return 0;"""

repl_find_time = """  findPathTimeAtPoint(obj, clickX, clickY, pathType) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (kfs.length < 2) {
      const stage = this.state.stages.find(s => s.id === this.state.currentStageId);
      const stageDuration = stage ? stage.duration : 5.0;
      if (this.state.currentTime > (kfs[0]?.time || 0) + 0.1) {
        return Math.round(this.state.currentTime * 20) / 20;
      }
      return Math.min(stageDuration, Math.round(((kfs[0]?.time || 0) + 1.0) * 20) / 20);
    }"""

norm_text = text.replace('\r\n', '\n')
norm_t1 = target_pointerup.replace('\r\n', '\n')
assert norm_t1 in norm_text, "target_pointerup not found"
norm_text = norm_text.replace(norm_t1, repl_pointerup.replace('\r\n', '\n'), 1)

norm_t2 = target_circle.replace('\r\n', '\n')
assert norm_t2 in norm_text, "target_circle not found"
norm_text = norm_text.replace(norm_t2, repl_circle.replace('\r\n', '\n'), 1)

norm_t3 = target_find_time.replace('\r\n', '\n')
assert norm_t3 in norm_text, "target_find_time not found"
norm_text = norm_text.replace(norm_t3, repl_find_time.replace('\r\n', '\n'), 1)

with open('js/stage.js', 'w', encoding='utf-8') as f:
    f.write(norm_text)
print("Updated js/stage.js successfully!")
