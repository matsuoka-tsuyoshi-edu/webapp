/**
 * --- script.js ---
 */

// --- 定数・変数 ---
const APP_VERSION = '20261130-2';
const VERSION_STORAGE_KEY = '2nen_tukue_app_version';
const GRID_ROWS = 5;
const GRID_COLS = 6;
const PADDING_TOP = 100;

// ゲーム状態
let gameState = {
    // 初期位置: x=4.5, y=4.5, dir=0(上)
    robot: { x: 4.5, y: 4.5, dir: 0, angle: 0 }, 
    targetItem: "",
    isRunning: false
};
// 囲みモードかどうか
let isEnclosureMode = false;

// 軌跡記録用
let isTracing = false;
let trajectoryPoints = [];
let trajectorySvg = null;

// Blockly ワークスペース
let blocklyWorkspace = null;
let isAdjustingViewport = false;
let currentHighlightedBlockId = null;

const items = ["牛にゅう", "ごまだしうどん", "カレー", "シチュー", "ケーキ"];

// DOM要素
const blocklyWrapper = document.getElementById('blockly-wrapper');
const btnCenterStart = document.getElementById('btn-center-start');
const btnCleanupBlocks = document.getElementById('btn-cleanup-blocks');
const classroom = document.getElementById('classroom');
const messageArea = document.getElementById('message-area');
const btnRun = document.getElementById('btn-run');
const btnReset = document.getElementById('btn-reset');
const btnClearCache = document.getElementById('btn-clear-cache');
const debugWindow = document.getElementById('debug-window');
const chkEnclosure = document.getElementById('chk-enclosure-mode');

// --- 0. キャッシュ無効化・強制削除リロード機能 ---

async function clearCacheAndReload() {
    try {
        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
        }
        if (location.protocol === 'http:' || location.protocol === 'https:') {
            const targets = [
                './index.html',
                './style.css?v=' + APP_VERSION,
                './script.js?v=' + APP_VERSION,
                './vendor/blockly/blockly.min.js?v=' + APP_VERSION
            ];
            await Promise.all(targets.map((u) => fetch(u, { cache: 'reload' }).catch(() => {})));
        }
    } catch (e) {
        // エラーが出ても再読み込みを試行
    }
    const base = location.href.split('?')[0].split('#')[0];
    location.replace(base + '?v=' + Date.now());
}

async function checkAndHealStaleCache() {
    const workspacePane = document.getElementById('workspace-pane');
    const modeArea = document.getElementById('mode-switch-area');
    const cssHealthy = workspacePane && modeArea
        && getComputedStyle(workspacePane).display === 'flex'
        && getComputedStyle(modeArea).position === 'absolute';

    let savedVersion = null;
    try {
        savedVersion = localStorage.getItem(VERSION_STORAGE_KEY);
    } catch (e) {}

    if (!cssHealthy) {
        let alreadyHealed = false;
        try {
            alreadyHealed = sessionStorage.getItem('2nen_tukue_cache_healed') === APP_VERSION;
            if (!alreadyHealed) {
                sessionStorage.setItem('2nen_tukue_cache_healed', APP_VERSION);
            }
        } catch (e) {}
        if (!alreadyHealed) {
            await clearCacheAndReload();
            return true;
        }
    }

    if (savedVersion !== APP_VERSION) {
        try {
            localStorage.setItem(VERSION_STORAGE_KEY, APP_VERSION);
        } catch (e) {}
    }
    return false;
}

// --- 1. 初期化処理 ---

async function initGame() {
    const reloading = await checkAndHealStaleCache();
    if (reloading) return;

    initBlocklyWorkspace();
    createClassroom();
    setNewOrder();
    resetRobot();
    
    if (chkEnclosure) {
        chkEnclosure.addEventListener('change', toggleEnclosureMode);
    }
    if (btnCenterStart) {
        btnCenterStart.addEventListener('click', scrollToStartBlock);
    }
    if (btnCleanupBlocks) {
        btnCleanupBlocks.addEventListener('click', () => {
            if (!blocklyWorkspace || gameState.isRunning) return;
            blocklyWorkspace.cleanUp();
            scrollToStartBlock();
        });
    }
    if (btnClearCache) {
        btnClearCache.addEventListener('click', () => {
            if (confirm('古いキャッシュを けして、さいしんの じょうたいに よみこみなおしますか？')) {
                clearCacheAndReload();
            }
        });
    }

    runTutorial();
}

function replaceLoopBlockKeepingChain(oldBlock, newType) {
    const countVal = oldBlock.getFieldValue('COUNT') || '2';
    const prevTarget = oldBlock.previousConnection && oldBlock.previousConnection.targetConnection;
    const nextTarget = oldBlock.nextConnection && oldBlock.nextConnection.targetConnection;
    const xy = oldBlock.getRelativeToSurfaceXY();

    if (prevTarget) prevTarget.disconnect();
    if (nextTarget) nextTarget.disconnect();
    oldBlock.dispose(false);

    const newBlock = blocklyWorkspace.newBlock(newType);
    newBlock.setFieldValue(String(countVal), 'COUNT');
    newBlock.initSvg();
    newBlock.render();

    if (prevTarget) {
        prevTarget.connect(newBlock.previousConnection);
    } else {
        newBlock.moveBy(xy.x, xy.y);
    }
    if (nextTarget) {
        newBlock.nextConnection.connect(nextTarget);
    }
    return newBlock;
}

function toggleEnclosureMode(e) {
    const isChecked = e.target.checked;

    if (!isChecked && blocklyWorkspace) {
        const enclosureBlocks = blocklyWorkspace.getBlocksByType('repeat_enclosure', false);
        const hasChildren = enclosureBlocks.some(block => block.getInputTargetBlock('DO') !== null);

        if (hasChildren) {
            alert('かこみのなかに ブロックが はいっているので\nモードを もどせません！');
            e.target.checked = true;
            return;
        }
    }

    isEnclosureMode = isChecked;
    if (blocklyWorkspace) {
        blocklyWorkspace.updateToolbox(getToolboxXml(isEnclosureMode));

        // ワークスペース上の既存の繰り返しブロックも切り替える
        Blockly.Events.setGroup(true);
        try {
            if (isEnclosureMode) {
                const prevBlocks = blocklyWorkspace.getBlocksByType('repeat_prev', false);
                prevBlocks.forEach(b => replaceLoopBlockKeepingChain(b, 'repeat_enclosure'));
            } else {
                const encBlocks = blocklyWorkspace.getBlocksByType('repeat_enclosure', false);
                encBlocks.forEach(b => replaceLoopBlockKeepingChain(b, 'repeat_prev'));
            }
        } finally {
            Blockly.Events.setGroup(false);
        }
        updateStartReturnButtonState();
        positionModeSwitchArea();
        setTimeout(positionModeSwitchArea, 50);
    }
}


async function runTutorial() {
    gameState.isRunning = true;
    btnRun.disabled = true;

    await wait(2000);
    showBubble('student', '', false);
    
    showBubble('robot', 'ぼくの いっぽは\nこれくらいだよ', true);
    await wait(1500);

    // チュートリアルの動きも少しゆっくりにします
    gameState.robot.y -= 1;
    updateRobotVisual();
    await wait(1000);

    gameState.robot.y += 1;
    updateRobotVisual();
    await wait(1000);

    const rBubble = document.getElementById('robot-bubble');
    if (rBubble) {
        rBubble.style.top = '60px'; 
        rBubble.style.zIndex = '600';
    }

    showBubble('robot', 'じゃぁ、\nどの ブロックを\nくみあわせようか？', true);

    gameState.isRunning = false;
    btnRun.disabled = false;
}

function createClassroom() {
    classroom.innerHTML = '';
    
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            const desk = document.createElement('div');
            desk.className = 'desk';
            cell.appendChild(desk);
            classroom.appendChild(cell);
        }
    }

    const cellWidth = classroom.clientWidth / GRID_COLS;
    const cellHeight = (classroom.clientHeight - PADDING_TOP) / GRID_ROWS;

    // --- 先生 ---
    const teacherDesk = document.createElement('div');
    teacherDesk.className = 'teacher-desk';
    const baseLeft = ((0 + 1) * cellWidth - (cellWidth/2) - (cellWidth*0.3));
    teacherDesk.style.left = (baseLeft + 30) + 'px'; 
    teacherDesk.style.top = '30px'; 
    teacherDesk.style.width = (cellWidth * 0.6) + 'px';
    teacherDesk.style.height = '50px';
    classroom.appendChild(teacherDesk);

    const teacher = document.createElement('div');
    teacher.id = 'teacher';
    teacher.className = 'character';
    teacher.textContent = '👩‍🏫';
    teacher.style.left = ((0 + 1) * cellWidth - 25 ) + 'px'; 
    teacher.style.top = '55px'; 
    teacher.style.zIndex = '10'; 
    
    const tBubble = document.createElement('div');
    tBubble.id = 'teacher-bubble';
    tBubble.className = 'bubble';
    tBubble.style.top = '-50px';
    tBubble.style.left = '5px';
    tBubble.style.transform = 'none';
    teacher.appendChild(tBubble);
    classroom.appendChild(teacher);

    // --- 生徒 ---
    const student = document.createElement('div');
    student.id = 'student';
    student.className = 'character';
    student.textContent = '👦';
    student.style.bottom = '-5px';
    student.style.right = '10px';
    
    const sBubble = document.createElement('div');
    sBubble.id = 'student-bubble';
    sBubble.className = 'bubble';
    sBubble.style.top = '-60px'; 
    sBubble.style.right = '0px'; 
    sBubble.style.left = 'auto';
    sBubble.style.transform = 'none';
    sBubble.style.width = '120px'; 
    student.appendChild(sBubble);
    classroom.appendChild(student);

    // --- ロボット ---
    const robot = document.createElement('div');
    robot.id = 'robot';
    robot.className = 'character';
    robot.textContent = '🤖';
    const rBubble = document.createElement('div');
    rBubble.id = 'robot-bubble';
    rBubble.className = 'bubble';
    rBubble.style.top = '-60px';
    robot.appendChild(rBubble);
    classroom.appendChild(robot);

    // 軌跡レイヤーの初期化
    initTrajectoryLayer();
}

// --- 軌跡（アニメーションと描画）処理 ---

function initTrajectoryLayer() {
    const oldSvg = classroom.querySelector('#trajectory-svg');
    if (oldSvg) oldSvg.remove();

    trajectorySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    trajectorySvg.id = 'trajectory-svg';
    classroom.appendChild(trajectorySvg);

    redrawTrajectory();
}

function clearTrajectory() {
    trajectoryPoints = [];
    if (trajectorySvg) {
        trajectorySvg.innerHTML = '';
    }
}

function getGridCenterPixels(gx, gy) {
    const cellWidth = classroom.clientWidth / GRID_COLS;
    const cellHeight = (classroom.clientHeight - PADDING_TOP) / GRID_ROWS;
    const px = (gx * cellWidth) + (cellWidth / 2);
    const py = (gy * cellHeight) + (cellHeight / 2) + PADDING_TOP;
    return { x: px, y: py };
}

function createCircleElement(cx, cy, animate = true) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', cx);
    circle.setAttribute('cy', cy);
    circle.setAttribute('r', '7');
    circle.setAttribute('class', 'trajectory-point');

    if (animate) {
        circle.style.transformOrigin = `${cx}px ${cy}px`;
        circle.style.transform = 'scale(0)';
        circle.style.transition = 'transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        trajectorySvg.appendChild(circle);
        requestAnimationFrame(() => {
            circle.style.transform = 'scale(1)';
        });
    } else {
        trajectorySvg.appendChild(circle);
    }
    return circle;
}

function addTrajectoryStartPoint(gx, gy) {
    clearTrajectory();
    trajectoryPoints.push({ x: gx, y: gy });
    if (!trajectorySvg) return;

    const pt = getGridCenterPixels(gx, gy);
    createCircleElement(pt.x, pt.y, true);
}

function addTrajectoryStep(fromX, fromY, toX, toY) {
    trajectoryPoints.push({ x: toX, y: toY });
    if (!trajectorySvg) return;

    const p1 = getGridCenterPixels(fromX, fromY);
    const p2 = getGridCenterPixels(toX, toY);

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const length = Math.sqrt(dx * dx + dy * dy);

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', p1.x);
    line.setAttribute('y1', p1.y);
    line.setAttribute('x2', p2.x);
    line.setAttribute('y2', p2.y);
    line.setAttribute('class', 'trajectory-line');
    line.style.strokeDasharray = `${length}`;
    line.style.strokeDashoffset = `${length}`;
    line.style.transition = 'stroke-dashoffset 0.5s ease';

    trajectorySvg.appendChild(line);

    requestAnimationFrame(() => {
        line.style.strokeDashoffset = '0';
    });

    // ロボットが交差点に到達するタイミング（約0.45秒後）に小さな赤丸を表示
    setTimeout(() => {
        if (trajectorySvg) {
            createCircleElement(p2.x, p2.y, true);
        }
    }, 450);
}

function redrawTrajectory() {
    if (!trajectorySvg) return;
    trajectorySvg.innerHTML = '';
    if (trajectoryPoints.length === 0) return;

    const startPt = getGridCenterPixels(trajectoryPoints[0].x, trajectoryPoints[0].y);
    createCircleElement(startPt.x, startPt.y, false);

    for (let i = 1; i < trajectoryPoints.length; i++) {
        const p1 = getGridCenterPixels(trajectoryPoints[i - 1].x, trajectoryPoints[i - 1].y);
        const p2 = getGridCenterPixels(trajectoryPoints[i].x, trajectoryPoints[i].y);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', p1.x);
        line.setAttribute('y1', p1.y);
        line.setAttribute('x2', p2.x);
        line.setAttribute('y2', p2.y);
        line.setAttribute('class', 'trajectory-line');
        trajectorySvg.appendChild(line);

        createCircleElement(p2.x, p2.y, false);
    }
}

function setNewOrder() {
    gameState.targetItem = items[Math.floor(Math.random() * items.length)];
    showBubble('teacher', `${gameState.targetItem} を\nもってきてください`, true);
    showBubble('student', `先生に\n${gameState.targetItem} を\nとどけて！`, true);
    if (messageArea) {
        messageArea.textContent = `もくひょう：${gameState.targetItem} を とどける`;
    }
}

function resetRobot() {
    clearAllHighlights();
    hideRunner();
    isTracing = false;
    clearTrajectory();
    gameState.robot = { x: 4.5, y: 4.5, dir: 0, angle: 0 };
    gameState.isRunning = false;

    updateRobotVisual();
    
    if(btnRun) {
        btnRun.style.display = 'inline-block';
        btnRun.disabled = false;
    }
    if(btnReset) {
        btnReset.style.display = 'none';
    }
    
    showBubble('robot', '', false);
    
    const rBubble = document.getElementById('robot-bubble');
    if (rBubble) {
        rBubble.style.top = '-60px';
    }
    showBubble('student', `先生に\n${gameState.targetItem} を\nとどけて！`, true);
}

function updateDebugInfo() {
    if (debugWindow) {
        const cx = gameState.robot.x.toFixed(2);
        const cy = gameState.robot.y.toFixed(2);
        const dirs = ['↑(0)', '→(1)', '↓(2)', '←(3)'];
        debugWindow.innerHTML = `X: ${cx}, Y: ${cy} <br>向き: ${dirs[gameState.robot.dir]}`;
    }
}

function updateRobotVisual() {
    const robot = document.getElementById('robot');
    if (!robot || !classroom.clientWidth) return;

    const cellWidth = classroom.clientWidth / GRID_COLS;
    const cellHeight = (classroom.clientHeight - PADDING_TOP) / GRID_ROWS;

    const left = (gameState.robot.x * cellWidth) + (cellWidth / 2) - 20;
    const top = (gameState.robot.y * cellHeight) + (cellHeight / 2) - 20 + PADDING_TOP;

    robot.style.transform = `translate(${left}px, ${top}px) rotate(${gameState.robot.angle}deg)`;
    updateDebugInfo();
}

function performAction(type) {
    if (type === 'left') {
        gameState.robot.dir = (gameState.robot.dir + 3) % 4;
        gameState.robot.angle -= 90;
    } 
    else if (type === 'right') {
        gameState.robot.dir = (gameState.robot.dir + 1) % 4;
        gameState.robot.angle += 90;
    } 
    else if (type === 'move') {
        let nextX = gameState.robot.x;
        let nextY = gameState.robot.y;
        
        if (gameState.robot.dir === 0) nextY -= 1;
        if (gameState.robot.dir === 1) nextX += 1;
        if (gameState.robot.dir === 2) nextY += 1;
        if (gameState.robot.dir === 3) nextX -= 1;

        if (nextX >= -0.5 && nextX <= 5.5 && nextY >= -1.5 && nextY <= 5.5) {
            const prevX = gameState.robot.x;
            const prevY = gameState.robot.y;
            gameState.robot.x = nextX;
            gameState.robot.y = nextY;
            if (isTracing) {
                addTrajectoryStep(prevX, prevY, nextX, nextY);
            }
        } else {
            console.log('行き止まり');
            showBubble('robot', 'これいじょう\nすすめないよ', true);
        }
    }
}

function checkResult() {
    updateDebugInfo();

    const isGoalX = Math.abs(gameState.robot.x - 0.5) < 0.1;
    const isGoalY = Math.abs(gameState.robot.y - (-0.5)) < 0.1;

    if (isGoalX && isGoalY) {
        showBubble('teacher', 'ありがとう！\nいただきまーす', true);
        showBubble('robot', 'やったー！', true);
        playWinEffect();
    } else {
        console.log(`Failed at X:${gameState.robot.x}, Y:${gameState.robot.y}`);
        showBubble('robot', 'あれ？\nたどりつけなかった', true);
        showBubble('teacher', 'こっちだよ～', true);
    }
}

// ---------------------------------------------------------
// --- ドラッグ&ドロップ機能 ---
// ---------------------------------------------------------

function showBubble(charId, text, show) {
    const bubble = document.getElementById(`${charId}-bubble`);
    if (bubble) {
        bubble.innerHTML = text.replace(/\n/g, '<br>');
        if (show) bubble.classList.add('show');
        else bubble.classList.remove('show');
    }
}

// ---------------------------------------------------------
// --- Blockly ワークスペース初期化＆設定 ---
// ---------------------------------------------------------

class FieldRubyLabel extends Blockly.FieldLabel {
    constructor(text, ruby, suffix) {
        super(text);
        this.rubyText_ = ruby || '';
        this.suffixText_ = suffix || '';
        this.rubyElement_ = null;
        this.suffixElement_ = null;
    }

    initView() {
        super.initView();
        if (this.rubyText_ && this.fieldGroup_) {
            this.rubyElement_ = Blockly.utils.dom.createSvgElement(
                Blockly.utils.Svg.TEXT,
                {
                    'class': 'blocklyText blocklyRubyText',
                    'text-anchor': 'middle'
                },
                this.fieldGroup_
            );
            this.rubyElement_.textContent = this.rubyText_;
        }
        if (this.suffixText_ && this.fieldGroup_) {
            this.suffixElement_ = Blockly.utils.dom.createSvgElement(
                Blockly.utils.Svg.TEXT,
                {
                    'class': 'blocklyText',
                    'text-anchor': 'start'
                },
                this.fieldGroup_
            );
            this.suffixElement_.textContent = this.suffixText_;
        }
    }

    updateSize_(margin) {
        super.updateSize_(margin);
        if (!this.rubyElement_ || !this.textElement_) return;

        const constants = this.getConstants();
        const kanjiWidth = this.size_.width;
        const rubyWidth = Blockly.utils.dom.getFastTextWidth(
            this.rubyElement_,
            9.5,
            'bold',
            '"Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif'
        );
        const headWidth = Math.max(kanjiWidth, rubyWidth + 2);
        const suffixWidth = this.suffixElement_
            ? Blockly.utils.dom.getFastTextWidth(
                this.suffixElement_,
                14,
                'bold',
                '"Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif'
            )
            : 0;

        const extraTop = 16;
        this.size_.width = headWidth + (suffixWidth ? suffixWidth + 2 : 0);
        this.size_.height = Math.max(this.size_.height, constants.FIELD_TEXT_HEIGHT + extraTop);

        const cx = headWidth / 2;
        const baseY = parseFloat(this.textElement_.getAttribute('y') || constants.FIELD_TEXT_BASELINE);
        const mainY = baseY + 11;

        this.textElement_.setAttribute('text-anchor', 'middle');
        this.textElement_.setAttribute('x', cx);
        this.textElement_.setAttribute('y', mainY);

        // ブロック上面のへこみ（ノッチ）に掛からないよう3px下に配置
        this.rubyElement_.setAttribute('x', cx);
        this.rubyElement_.setAttribute('y', 10.5);

        if (this.suffixElement_) {
            this.suffixElement_.setAttribute('x', headWidth + 2);
            this.suffixElement_.setAttribute('y', mainY);
        }
    }

    static fromJson(options) {
        return new FieldRubyLabel(options['text'], options['ruby'], options['suffix']);
    }
}

function setupBlocklyDefinitions() {
    if (!Blockly.fieldRegistry.fromJson || !setupBlocklyDefinitions._rubyRegistered) {
        try {
            Blockly.fieldRegistry.register('field_ruby_label', FieldRubyLabel);
        } catch (e) {}
        setupBlocklyDefinitions._rubyRegistered = true;
    }

    // 児童向け日本語メッセージ
    if (Blockly.Msg) {
        Object.assign(Blockly.Msg, {
            DUPLICATE_BLOCK: 'ふくせい（コピー）',
            DELETE_BLOCK: 'ブロックを けす',
            DELETE_X_BLOCKS: '%1 個のブロックを けす',
            DELETE_ALL_BLOCKS: '%1 個のブロックを すべて けしますか？',
            UNDO: 'ひとつ もどす',
            REDO: 'やりなおす',
            CLEAN_UP: 'ブロックを きれいに ならべる',
            HELP: 'ヘルプ'
        });
    }

    // 低学年に不要な右クリックメニュー項目を非表示にする
    if (Blockly.ContextMenuRegistry && Blockly.ContextMenuRegistry.registry) {
        const removeMenuIds = [
            'blockInline',
            'blockComment',
            'blockCollapseExpand',
            'blockDisable',
            'blockHelp',
            'collapseWorkspace',
            'expandWorkspace'
        ];
        removeMenuIds.forEach((id) => {
            try {
                if (Blockly.ContextMenuRegistry.registry.getItem(id)) {
                    Blockly.ContextMenuRegistry.registry.unregister(id);
                }
            } catch (e) {}
        });
    }

    const repeatOptions = [
        ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'],
        ['6', '6'], ['7', '7'], ['8', '8'], ['9', '9']
    ];

    Blockly.defineBlocksWithJsonArray([
        {
            type: 'start_flag',
            message0: '🏴 はじまり',
            nextStatement: null,
            colour: '#FF9800',
            hat: 'cap'
        },
        {
            type: 'move_forward',
            message0: 'つくえ１つぶん %1 まえに すすむ',
            args0: [{ type: 'input_dummy' }],
            previousStatement: null,
            nextStatement: null,
            colour: '#4CAF50'
        },
        {
            type: 'turn_left',
            message0: '%1',
            args0: [{ type: 'field_ruby_label', text: '左', ruby: 'ひだり', suffix: 'を むく' }],
            previousStatement: null,
            nextStatement: null,
            colour: '#2196F3'
        },
        {
            type: 'turn_right',
            message0: '%1',
            args0: [{ type: 'field_ruby_label', text: '右', ruby: 'みぎ', suffix: 'を むく' }],
            previousStatement: null,
            nextStatement: null,
            colour: '#E91E63'
        },
        {
            type: 'repeat_prev',
            message0: 'まえの うごきを %1 %2 かい くりかえす',
            args0: [
                { type: 'input_dummy' },
                { type: 'field_dropdown', name: 'COUNT', options: repeatOptions }
            ],
            previousStatement: null,
            nextStatement: null,
            colour: '#9C27B0'
        },
        {
            type: 'repeat_enclosure',
            message0: '%1 かい くりかえす %2 %3',
            args0: [
                { type: 'field_dropdown', name: 'COUNT', options: repeatOptions },
                { type: 'input_dummy' },
                { type: 'input_statement', name: 'DO' }
            ],
            previousStatement: null,
            nextStatement: null,
            colour: '#9C27B0'
        }
    ]);
}

function getToolboxXml(enclosureMode) {
    const loopBlock = enclosureMode
        ? '<block type="repeat_enclosure"><field name="COUNT">2</field></block>'
        : '<block type="repeat_prev"><field name="COUNT">2</field></block>';
    return `
        <xml id="toolbox">
            <block type="move_forward"></block>
            <block type="turn_left"></block>
            <block type="turn_right"></block>
            ${loopBlock}
        </xml>
    `;
}

function initBlocklyWorkspace() {
    setupBlocklyDefinitions();

    const kidsTheme = Blockly.Theme.defineTheme('kids2nenTheme', {
        base: Blockly.Themes.Zelos || Blockly.Themes.Classic,
        startHats: true,
        componentStyles: {
            workspaceBackgroundColour: '#fffde7',
            toolboxBackgroundColour: '#e8f5e9',
            flyoutBackgroundColour: '#e8f5e9',
            flyoutForegroundColour: '#333333',
            flyoutOpacity: 1,
            scrollbarColour: '#bdbdbd',
            scrollbarOpacity: 0.75
        },
        fontStyle: {
            family: '"Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif',
            weight: 'bold',
            size: 14
        }
    });

    blocklyWorkspace = Blockly.inject('blocklyDiv', {
        renderer: 'zelos',
        theme: kidsTheme,
        toolbox: getToolboxXml(isEnclosureMode),
        media: './vendor/blockly/media/',
        scrollbars: true,
        trashcan: true,
        grid: {
            spacing: 20,
            length: 2,
            colour: '#d7ccc8',
            snap: false
        },
        move: {
            scrollbars: {
                horizontal: true,
                vertical: true
            },
            drag: true,
            wheel: true
        },
        zoom: {
            controls: true,
            wheel: false,
            startScale: 1.0,
            maxScale: 1.5,
            minScale: 0.65,
            scaleSpeed: 1.15
        }
    });

    ensureStartBlock();
    scrollToStartBlock();
    positionModeSwitchArea();
    setTimeout(positionModeSwitchArea, 50);

    blocklyWorkspace.addChangeListener((event) => {
        if (!event) return;

        // ブロック編集時は実行中ハイライト・アシスタント表示を消す
        if (!gameState.isRunning && (
            event.type === Blockly.Events.BLOCK_MOVE ||
            event.type === Blockly.Events.BLOCK_CREATE ||
            event.type === Blockly.Events.BLOCK_DELETE ||
            event.type === Blockly.Events.BLOCK_CHANGE
        )) {
            clearAllHighlights();
            hideRunner();
        }

        // ブロックがくっついた瞬間の「かしゃんっ」アニメーション
        if (event.type === Blockly.Events.BLOCK_MOVE && event.newParentId) {
            const movedBlock = blocklyWorkspace.getBlockById(event.blockId);
            const svgRoot = movedBlock && movedBlock.getSvgRoot();
            if (svgRoot) {
                svgRoot.classList.remove('just-snapped');
                void svgRoot.offsetWidth;
                svgRoot.classList.add('just-snapped');
                setTimeout(() => svgRoot.classList.remove('just-snapped'), 260);
            }
        }

        // スクロールしすぎ防止＆「はじまりへ もどる」ボタン強調更新
        if (event.type === Blockly.Events.VIEWPORT_CHANGE ||
            event.type === Blockly.Events.BLOCK_MOVE ||
            event.type === Blockly.Events.BLOCK_DELETE) {
            clampViewportToBlocks();
            updateStartReturnButtonState();
        }
    });
}

function ensureStartBlock() {
    if (!blocklyWorkspace) return null;
    const existing = blocklyWorkspace.getBlocksByType('start_flag', false);
    if (existing.length > 0) {
        const sb = existing[0];
        sb.setDeletable(false);
        sb.setMovable(false);
        sb.isDuplicatable = () => false;
        return sb;
    }

    Blockly.Events.disable();
    let startBlock = null;
    try {
        const xml = Blockly.utils.xml.textToDom('<xml><block type="start_flag" x="30" y="30"></block></xml>');
        Blockly.Xml.domToWorkspace(xml, blocklyWorkspace);
        startBlock = blocklyWorkspace.getBlocksByType('start_flag', false)[0];
        if (startBlock) {
            startBlock.setDeletable(false);
            startBlock.setMovable(false);
            startBlock.isDuplicatable = () => false;
        }
    } finally {
        Blockly.Events.enable();
    }
    return startBlock;
}

function positionModeSwitchArea() {
    const modeArea = document.getElementById('mode-switch-area');
    const wrapper = document.getElementById('blockly-wrapper');
    if (!modeArea || !wrapper || !blocklyWorkspace) return;

    const flyout = blocklyWorkspace.getFlyout();
    const flyoutWs = flyout && flyout.getWorkspace ? flyout.getWorkspace() : null;
    const flyoutWidth = flyout ? flyout.getWidth() : 240;

    let blocksBottom = 355;
    if (flyoutWs) {
        const m = flyoutWs.getMetrics();
        if (m && m.contentHeight > 0) {
            blocksBottom = m.contentTop + m.contentHeight;
        }
    }

    const wrapperHeight = wrapper.clientHeight || 600;
    const areaHeight = modeArea.offsetHeight || 64;
    // ブロック一覧（「まえの うごきを ● かい くりかえす」）の下 約95px に配置（画面下端からはみ出ないよう調整）
    const desiredTop = blocksBottom + 95;
    const maxTop = Math.max(blocksBottom + 16, wrapperHeight - areaHeight - 16);
    const finalTop = Math.min(desiredTop, maxTop);

    modeArea.style.top = `${Math.round(finalTop)}px`;
    modeArea.style.width = `${Math.max(180, Math.round(flyoutWidth - 20))}px`;
    modeArea.style.left = '10px';

    if (btnCleanupBlocks) {
        btnCleanupBlocks.style.left = `${Math.round(flyoutWidth + 12)}px`;
    }
}

function getBlockOwnRect(block) {
    if (!block || !block.getSvgRoot()) return null;
    const svgRoot = block.getSvgRoot();
    const ownPath = svgRoot.querySelector(':scope > path.blocklyPath');
    return (ownPath || svgRoot).getBoundingClientRect();
}

function clampViewportToBlocks() {
    if (!blocklyWorkspace || isAdjustingViewport || blocklyWorkspace.isDragging()) return;
    const metrics = blocklyWorkspace.getMetrics();
    if (!metrics || metrics.contentWidth <= 0 || metrics.contentHeight <= 0) return;

    // ブロック群から大きく離れて迷子にならないようスクロール範囲を制限
    const keepVisible = 120;
    const topLeftMargin = 60;
    const minScrollX = -(metrics.contentLeft + metrics.contentWidth - keepVisible);
    const maxScrollX = -(metrics.contentLeft - topLeftMargin);
    const minScrollY = -(metrics.contentTop + metrics.contentHeight - keepVisible);
    const maxScrollY = -(metrics.contentTop - topLeftMargin);

    const lowX = Math.min(minScrollX, maxScrollX);
    const highX = Math.max(minScrollX, maxScrollX);
    const lowY = Math.min(minScrollY, maxScrollY);
    const highY = Math.max(minScrollY, maxScrollY);

    const curX = blocklyWorkspace.scrollX;
    const curY = blocklyWorkspace.scrollY;
    const clampedX = Math.max(lowX, Math.min(highX, curX));
    const clampedY = Math.max(lowY, Math.min(highY, curY));

    if (Math.abs(clampedX - curX) > 1 || Math.abs(clampedY - curY) > 1) {
        isAdjustingViewport = true;
        try {
            blocklyWorkspace.scroll(clampedX, clampedY);
        } finally {
            isAdjustingViewport = false;
        }
    }
}

function scrollToStartBlock() {
    if (!blocklyWorkspace) return;
    const startBlock = ensureStartBlock();
    isAdjustingViewport = true;
    try {
        blocklyWorkspace.setScale(1.0);
        if (startBlock) {
            const xy = startBlock.getRelativeToSurfaceXY();
            blocklyWorkspace.scroll(-(xy.x - 30), -(xy.y - 30));
        } else {
            blocklyWorkspace.scroll(0, 0);
        }
    } finally {
        isAdjustingViewport = false;
    }
    updateStartReturnButtonState();
}

function updateStartReturnButtonState() {
    if (!blocklyWorkspace || !btnCenterStart || !blocklyWrapper) return;
    const startBlock = blocklyWorkspace.getBlocksByType('start_flag', false)[0];
    const blockRect = getBlockOwnRect(startBlock);
    if (!blockRect) return;

    const wrapperRect = blocklyWrapper.getBoundingClientRect();
    const flyout = blocklyWorkspace.getFlyout();
    const flyoutWidth = flyout ? flyout.getWidth() : 0;
    const visibleLeft = wrapperRect.left + flyoutWidth;

    const outOfView = (
        blockRect.bottom < wrapperRect.top + 10 ||
        blockRect.top > wrapperRect.bottom - 10 ||
        blockRect.right < visibleLeft + 10 ||
        blockRect.left > wrapperRect.right - 10 ||
        Math.abs(blocklyWorkspace.scale - 1.0) > 0.05
    );
    btnCenterStart.classList.toggle('needs-return', outOfView);
}

// ---------------------------------------------------------
// --- ブロックハイライト＆案内アシスタントくん機能 ---
// ---------------------------------------------------------

const ASSISTANT_ANIMALS = ['🐶', '🐱', '🐰', '🐻', '🐼', '🐵', '🦊', '🐥', '🐸', '🐨'];

function pickRandomAssistant() {
    const animal = ASSISTANT_ANIMALS[Math.floor(Math.random() * ASSISTANT_ANIMALS.length)];
    const iconEl = document.getElementById('runner-icon');
    if (iconEl) {
        iconEl.textContent = animal;
    }
}

function highlightBlock(block) {
    clearAllHighlights();
    if (block && block.getSvgRoot()) {
        block.getSvgRoot().classList.add('block-executing');
        currentHighlightedBlockId = block.id;
    }
}

function highlightLoopHeader(loopBlock) {
    clearAllHighlights();
    if (loopBlock && loopBlock.getSvgRoot()) {
        loopBlock.getSvgRoot().classList.add('block-executing-loop');
        currentHighlightedBlockId = loopBlock.id;
    }
}

function clearAllHighlights() {
    if (blocklyWorkspace && currentHighlightedBlockId) {
        const prev = blocklyWorkspace.getBlockById(currentHighlightedBlockId);
        if (prev && prev.getSvgRoot()) {
            prev.getSvgRoot().classList.remove('block-executing', 'block-executing-loop');
        }
    }
    currentHighlightedBlockId = null;
    document.querySelectorAll('.block-executing, .block-executing-loop').forEach(el => {
        el.classList.remove('block-executing', 'block-executing-loop');
    });
}

function ensureBlockVisibleInViewport(block) {
    if (!blocklyWorkspace || !block || !blocklyWrapper) return;
    const blockRect = getBlockOwnRect(block);
    if (!blockRect) return;
    const wrapperRect = blocklyWrapper.getBoundingClientRect();
    const headerHeight = block.type === 'repeat_enclosure'
        ? Math.min(blockRect.height, 48 * blocklyWorkspace.scale)
        : blockRect.height;
    const targetBottom = blockRect.top + headerHeight;

    let dy = 0;
    if (blockRect.top < wrapperRect.top + 20) {
        dy = (wrapperRect.top + 30) - blockRect.top;
    } else if (targetBottom > wrapperRect.bottom - 30) {
        dy = (wrapperRect.bottom - 40) - targetBottom;
    }
    if (Math.abs(dy) > 2) {
        isAdjustingViewport = true;
        try {
            blocklyWorkspace.scroll(blocklyWorkspace.scrollX, blocklyWorkspace.scrollY + dy);
        } finally {
            isAdjustingViewport = false;
        }
        updateStartReturnButtonState();
        positionModeSwitchArea();
        setTimeout(positionModeSwitchArea, 50);
    }
}

function moveRunnerToBlock(block, bubbleText = '') {
    const runner = document.getElementById('workspace-runner');
    if (!runner || !block || !blocklyWrapper) return;

    ensureBlockVisibleInViewport(block);

    const wsRect = blocklyWrapper.getBoundingClientRect();
    const blockRect = getBlockOwnRect(block);
    if (!blockRect) return;
    const scale = blocklyWorkspace ? blocklyWorkspace.scale : 1;

    // 囲み型ループはヘッダー行の横に配置する
    const targetHeight = block.type === 'repeat_enclosure'
        ? Math.min(blockRect.height, 48 * scale)
        : blockRect.height;

    const left = blockRect.right - wsRect.left + 10;
    const top = (blockRect.top - wsRect.top) + (targetHeight / 2) - 19;

    runner.style.left = `${left}px`;
    runner.style.top = `${top}px`;
    runner.classList.remove('hidden');

    const bubble = document.getElementById('runner-bubble');
    if (bubble) {
        if (bubbleText) {
            bubble.textContent = bubbleText;
            bubble.classList.add('show');
        } else {
            bubble.textContent = '';
            bubble.classList.remove('show');
        }
    }
}

function hideRunner() {
    const runner = document.getElementById('workspace-runner');
    if (runner) {
        runner.classList.add('hidden');
        const bubble = document.getElementById('runner-bubble');
        if (bubble) bubble.classList.remove('show');
    }
}

// ---------------------------------------------------------
// --- 実行ロジック ---
// ---------------------------------------------------------

btnRun.addEventListener('click', async () => {
    if (gameState.isRunning) return;
    gameState.isRunning = true;
    btnRun.disabled = true;

    showBubble('student', '', false);

    const startBlock = ensureStartBlock();
    if (!startBlock) {
        alert('「はじまり」ブロックが みつからないよ。');
        finishRun();
        return;
    }

    const firstCommandBlock = startBlock.getNextBlock();
    if (!firstCommandBlock) {
        showBubble('robot', 'プログラミング\nしてね', true);
        finishRun();
        return;
    }

    // アシスタント動物をランダムに決定
    pickRandomAssistant();

    // 軌跡記録を開始し、スタート位置に赤丸を表示
    isTracing = true;
    addTrajectoryStartPoint(gameState.robot.x, gameState.robot.y);

    // 「はじまり」ブロックを光らせて出発の演出
    highlightBlock(startBlock);
    moveRunnerToBlock(startBlock, 'アシスタントです！');
    showBubble('robot', 'しゅっぱつ！', true);
    await wait(1000);
    showBubble('robot', '', false);
    clearAllHighlights();

    await runBlockChain(firstCommandBlock);

    clearAllHighlights();
    hideRunner();
    checkResult();
    finishRun();
});

function finishRun() {
    clearAllHighlights();
    hideRunner();
    isTracing = false;
    gameState.isRunning = false;
    btnRun.disabled = false;
    btnRun.style.display = 'none';
    btnReset.style.display = 'inline-block';
    if (!gameState.isRunning && btnRun.style.display !== 'none') {
        showBubble('student', `先生に\n${gameState.targetItem} を\nとどけて！`, true);
    }
}

async function runBlockChain(block, loopContext = null) {
    let current = block;
    let lastAction = null;

    while (current) {
        const type = current.type;

        if (type === 'move_forward' || type === 'turn_left' || type === 'turn_right') {
            const actionMap = {
                move_forward: 'move',
                turn_left: 'left',
                turn_right: 'right'
            };
            const action = actionMap[type];
            highlightBlock(current);
            moveRunnerToBlock(current, loopContext || '');
            await performAction(action);
            updateRobotVisual();
            await wait(1000);
            clearAllHighlights();
            lastAction = action;
        } else if (type === 'repeat_prev') {
            const count = parseInt(current.getFieldValue('COUNT'), 10) || 2;
            if (lastAction) {
                for (let i = 0; i < count; i++) {
                    const loopText = `いま、${i + 1}かいめ だよ`;
                    highlightBlock(current);
                    moveRunnerToBlock(current, loopText);
                    await performAction(lastAction);
                    updateRobotVisual();
                    await wait(900);
                    clearAllHighlights();
                    await wait(100);
                }
            } else {
                highlightBlock(current);
                moveRunnerToBlock(current, 'まえの うごきがないよ');
                await wait(800);
                clearAllHighlights();
            }
        } else if (type === 'repeat_enclosure') {
            const count = parseInt(current.getFieldValue('COUNT'), 10) || 2;
            const innerFirst = current.getInputTargetBlock('DO');
            if (innerFirst) {
                for (let i = 0; i < count; i++) {
                    const loopText = `いま、${i + 1}かいめ だよ`;
                    highlightLoopHeader(current);
                    moveRunnerToBlock(current, loopText);
                    await wait(500);
                    clearAllHighlights();
                    await runBlockChain(innerFirst, loopText);
                }
            }
        }

        current = current.getNextBlock();
    }
}

function playWinEffect() {
    classroom.style.backgroundColor = '#F48FB1';
    setTimeout(() => {
        classroom.style.backgroundColor = '#8D6E63';
    }, 2000);
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

window.onload = initGame;
window.onresize = () => {
    createClassroom();
    updateRobotVisual();
    if (blocklyWorkspace) {
        Blockly.svgResize(blocklyWorkspace);
        updateStartReturnButtonState();
        positionModeSwitchArea();
        setTimeout(positionModeSwitchArea, 50);
    }
};

btnReset.addEventListener('click', () => {
    resetRobot();
});