// game.js - 五子棋游戏逻辑与AI
// 本文件负责游戏初始化、棋盘绘制、胜负判断、悔棋和AI对手

// ==================== 第一部分：游戏配置常量 ====================

const BOARD_SIZE = 15;          // 棋盘是 15x15 的网格
const CELL_SIZE = 40;           // 每个格子 40 像素
const BOARD_PADDING = 20;       // 棋盘边缘留白 20 像素
const CANVAS_SIZE = BOARD_PADDING * 2 + (BOARD_SIZE - 1) * CELL_SIZE;  // 画布总尺寸 = 600

// 难度配置表：每个难度有搜索深度和随机失误率
const DIFFICULTY_CONFIG = {
    easy: { depth: 1, randomness: 0.3 },    // 简单：30%概率故意下错
    medium: { depth: 1, randomness: 0.1 },  // 中等：10%概率故意下错
    hard: { depth: 2, randomness: 0 }       // 困难：总是最优解
};

// ==================== 第二部分：游戏状态变量 ====================

// gameState 对象集中存放游戏运行时的所有状态
// board: 二维数组，0=空位, 1=黑棋, 2=白棋
// currentPlayer: 当前轮到谁，1=黑棋先走, 2=白棋
// gameMode: 'pvp'本地对战 或 'ai'人机对战
// difficulty: AI难度
// gameOver: 游戏是否结束
// moveHistory: 记录每一步，用于悔棋
// winningLine: 获胜的五个棋子坐标
// hoverPos: 鼠标悬停的格子，用于预览效果
let gameState = {
    board: [],
    currentPlayer: 1,
    gameMode: 'pvp',
    difficulty: 'medium',
    gameOver: false,
    moveHistory: [],
    winningLine: null,
    hoverPos: null
};

// ==================== 第三部分：获取页面元素 ====================

const menuScreen = document.getElementById('menuScreen');
const gameScreen = document.getElementById('gameScreen');
const canvas = document.getElementById('gameBoard');
const ctx = canvas.getContext('2d');
const winOverlay = document.getElementById('winOverlay');
const particlesContainer = document.getElementById('particles');

// getContext('2d') 返回 Canvas 的2D绘图上下文，所有画图操作都通过它完成

// ==================== 第四部分：初始化函数 ====================

function init() {
    createParticles();
    setupCanvas();
    bindEvents();
    resetGame();
}

// 生成背景粒子特效：创建40个小圆点，随机位置、颜色、动画速度
function createParticles() {
    for (let i = 0; i < 40; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        particle.style.left = Math.random() * 100 + '%';
        particle.style.animationDuration = (Math.random() * 10 + 8) + 's';
        particle.style.animationDelay = (Math.random() * 5) + 's';
        const colors = ['var(--neon-cyan)', 'var(--neon-pink)', 'var(--neon-purple)'];
        particle.style.background = colors[Math.floor(Math.random() * colors.length)];
        particle.style.boxShadow = `0 0 6px ${particle.style.background}`;
        particlesContainer.appendChild(particle);
    }
}

// 设置画布尺寸，并做高DPI适配（高清屏不模糊）
function setupCanvas() {
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = CANVAS_SIZE + 'px';
    canvas.style.height = CANVAS_SIZE + 'px';
    canvas.width = CANVAS_SIZE * dpr;
    canvas.height = CANVAS_SIZE * dpr;
    ctx.scale(dpr, dpr);
}

// ==================== 第五部分：事件绑定 ====================

function bindEvents() {
    // 主菜单按钮
    document.getElementById('btnPvp').addEventListener('click', () => {
        startGame('pvp');
    });
    
    document.getElementById('btnAi').addEventListener('click', () => {
        document.querySelector('.menu-buttons').style.display = 'none';
        document.getElementById('difficultySelect').style.display = 'block';
    });
    
    document.getElementById('backFromDiff').addEventListener('click', () => {
        document.querySelector('.menu-buttons').style.display = 'flex';
        document.getElementById('difficultySelect').style.display = 'none';
    });
    
    // 难度选择按钮：读取 data-level 属性知道玩家选了什么难度
    document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            startGame('ai', btn.dataset.level);
        });
    });
    
    // 游戏控制按钮
    document.getElementById('backToMenu').addEventListener('click', backToMenu);
    document.getElementById('restartBtn').addEventListener('click', () => {
        resetGame();
        winOverlay.classList.remove('active');
    });
    document.getElementById('undoBtn').addEventListener('click', undoMove);
    
    // 画布鼠标交互
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseleave', () => {
        gameState.hoverPos = null;
        drawBoard();
    });
    canvas.addEventListener('click', handleClick);
}

// ==================== 第六部分：游戏流程控制 ====================

function startGame(mode, difficulty = 'medium') {
    gameState.gameMode = mode;
    gameState.difficulty = difficulty;
    document.getElementById('gameModeBadge').textContent = mode === 'pvp' ? '本地对战' : '人机对战';
    document.getElementById('whiteName').textContent = mode === 'pvp' ? '白棋' : 'AI';
    menuScreen.classList.remove('active');
    gameScreen.classList.add('active');
    resetGame();
}

function backToMenu() {
    gameScreen.classList.remove('active');
    menuScreen.classList.add('active');
    document.querySelector('.menu-buttons').style.display = 'flex';
    document.getElementById('difficultySelect').style.display = 'none';
}

function resetGame() {
    // 创建 15x15 的二维数组，所有位置初始为 0（空位）
    gameState.board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0));
    gameState.currentPlayer = 1;
    gameState.gameOver = false;
    gameState.moveHistory = [];
    gameState.winningLine = null;
    gameState.hoverPos = null;
    winOverlay.classList.remove('active');
    updateUI();
    drawBoard();
}

function updateUI() {
    document.getElementById('moveCount').textContent = gameState.moveHistory.length;
    const blackTurn = document.getElementById('blackTurn');
    const whiteTurn = document.getElementById('whiteTurn');
    if (gameState.currentPlayer === 1) {
        blackTurn.classList.add('active');
        whiteTurn.classList.remove('active');
    } else {
        blackTurn.classList.remove('active');
        whiteTurn.classList.add('active');
    }
    document.getElementById('undoBtn').disabled = gameState.moveHistory.length === 0 || gameState.gameOver;
}

// ==================== 第七部分：棋盘绘制 ====================

function drawBoard() {
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    
    // 第1层：画背景
    ctx.fillStyle = '#1a1a25';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    
    // 第2层：画网格线
    ctx.strokeStyle = '#2a2a3a';
    ctx.lineWidth = 1;
    for (let i = 0; i < BOARD_SIZE; i++) {
        const pos = BOARD_PADDING + i * CELL_SIZE;
        ctx.beginPath();
        ctx.moveTo(pos, BOARD_PADDING);
        ctx.lineTo(pos, CANVAS_SIZE - BOARD_PADDING);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(BOARD_PADDING, pos);
        ctx.lineTo(CANVAS_SIZE - BOARD_PADDING, pos);
        ctx.stroke();
    }
    
    // 第3层：画星位（天元和小星）
    const stars = [
        [3, 3], [3, 7], [3, 11],
        [7, 3], [7, 7], [7, 11],
        [11, 3], [11, 7], [11, 11]
    ];
    ctx.fillStyle = '#3a3a4a';
    for (const [r, c] of stars) {
        const x = BOARD_PADDING + c * CELL_SIZE;
        const y = BOARD_PADDING + r * CELL_SIZE;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // 第4层：画棋子
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (gameState.board[r][c] !== 0) {
                drawStone(r, c, gameState.board[r][c]);
            }
        }
    }
    
    // 第5层：画获胜连线
    if (gameState.winningLine) {
        drawWinningLine();
    }
    
    // 第6层：画悬停预览
    if (gameState.hoverPos && !gameState.gameOver && gameState.board[gameState.hoverPos.r][gameState.hoverPos.c] === 0) {
        drawHoverPreview(gameState.hoverPos.r, gameState.hoverPos.c);
    }
    
    // 第7层：标记最后一步
    if (gameState.moveHistory.length > 0) {
        const last = gameState.moveHistory[gameState.moveHistory.length - 1];
        drawLastMoveMarker(last.r, last.c);
    }
}

function drawStone(r, c, player) {
    const x = BOARD_PADDING + c * CELL_SIZE;
    const y = BOARD_PADDING + r * CELL_SIZE;
    const radius = CELL_SIZE * 0.38;
    
    if (player === 1) {
        // 黑棋：青色发光效果
        ctx.shadowColor = 'rgba(0, 240, 255, 0.4)';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#0a0a0f';
        ctx.fill();
        const grad = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, radius);
        grad.addColorStop(0, '#2a2a35');
        grad.addColorStop(1, '#08080a');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.shadowBlur = 0;
    } else {
        // 白棋：白色发光效果
        ctx.shadowColor = 'rgba(255, 255, 255, 0.4)';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        const grad = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, radius);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.7, '#d0d0d0');
        grad.addColorStop(1, '#9090a0');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

function drawHoverPreview(r, c) {
    const x = BOARD_PADDING + c * CELL_SIZE;
    const y = BOARD_PADDING + r * CELL_SIZE;
    const radius = CELL_SIZE * 0.38;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (gameState.currentPlayer === 1) {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.3)';
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.6)';
    } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    }
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function drawLastMoveMarker(r, c) {
    const x = BOARD_PADDING + c * CELL_SIZE;
    const y = BOARD_PADDING + r * CELL_SIZE;
    ctx.strokeStyle = gameState.board[r][c] === 1 ? 'rgba(0, 240, 255, 0.8)' : 'rgba(255, 0, 170, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, CELL_SIZE * 0.45, 0, Math.PI * 2);
    ctx.stroke();
}

function drawWinningLine() {
    const [[r1, c1], [r2, c2]] = [gameState.winningLine[0], gameState.winningLine[gameState.winningLine.length - 1]];
    const x1 = BOARD_PADDING + c1 * CELL_SIZE;
    const y1 = BOARD_PADDING + r1 * CELL_SIZE;
    const x2 = BOARD_PADDING + c2 * CELL_SIZE;
    const y2 = BOARD_PADDING + r2 * CELL_SIZE;
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // 白色内芯闪烁效果
    ctx.globalAlpha = 0.5 + Math.sin(Date.now() / 200) * 0.3;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = 1;
}

// ==================== 第八部分：鼠标交互处理 ====================

// 将鼠标在画布上的点击/移动位置，转换成棋盘上的行列坐标
function getBoardPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width / (window.devicePixelRatio || 1));
    const y = (e.clientY - rect.top) * (canvas.height / rect.height / (window.devicePixelRatio || 1));
    const c = Math.round((x - BOARD_PADDING) / CELL_SIZE);
    const r = Math.round((y - BOARD_PADDING) / CELL_SIZE);
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        return { r, c };
    }
    return null;
}

function handleMouseMove(e) {
    if (gameState.gameOver) return;
    if (gameState.gameMode === 'ai' && gameState.currentPlayer === 2) return;
    const pos = getBoardPos(e);
    if (pos && (!gameState.hoverPos || gameState.hoverPos.r !== pos.r || gameState.hoverPos.c !== pos.c)) {
        gameState.hoverPos = pos;
        drawBoard();
    } else if (!pos && gameState.hoverPos) {
        gameState.hoverPos = null;
        drawBoard();
    }
}

function handleClick(e) {
    if (gameState.gameOver) return;
    if (gameState.gameMode === 'ai' && gameState.currentPlayer === 2) return;
    const pos = getBoardPos(e);
    if (pos && gameState.board[pos.r][pos.c] === 0) {
        makeMove(pos.r, pos.c);
    }
}

function makeMove(r, c) {
    gameState.board[r][c] = gameState.currentPlayer;
    gameState.moveHistory.push({ r, c, player: gameState.currentPlayer });
    drawBoard();
    
    // 检查胜负
    const winLine = checkWin(r, c, gameState.currentPlayer);
    if (winLine) {
        gameState.winningLine = winLine;
        gameState.gameOver = true;
        updateUI();
        requestAnimationFrame(animateWinLine);
        setTimeout(() => {
            showWinScreen();
        }, 800);
        return;
    }
    
    // 检查平局
    if (gameState.moveHistory.length >= BOARD_SIZE * BOARD_SIZE) {
        gameState.gameOver = true;
        updateUI();
        setTimeout(() => showDrawScreen(), 500);
        return;
    }
    
    // 切换玩家
    gameState.currentPlayer = gameState.currentPlayer === 1 ? 2 : 1;
    updateUI();
    drawBoard();
    
    // AI 回合
    if (gameState.gameMode === 'ai' && gameState.currentPlayer === 2 && !gameState.gameOver) {
        setTimeout(aiMove, 300);
    }
}

function animateWinLine() {
    if (!gameState.gameOver || !gameState.winningLine) return;
    drawBoard();
    requestAnimationFrame(animateWinLine);
}

function showWinScreen() {
    const winStone = document.getElementById('winStone');
    const winText = document.getElementById('winText');
    winStone.style.display = 'block';
    const winner = gameState.moveHistory[gameState.moveHistory.length - 1].player;
    winStone.className = 'win-stone ' + (winner === 1 ? 'black' : 'white');
    if (gameState.gameMode === 'ai') {
        winText.textContent = winner === 1 ? '你获胜了！' : 'AI 获胜！';
    } else {
        winText.textContent = (winner === 1 ? '黑棋' : '白棋') + ' 获胜！';
    }
    winText.style.textShadow = winner === 1 
        ? '0 0 20px var(--neon-cyan), 0 0 40px var(--neon-cyan)'
        : '0 0 20px var(--neon-pink), 0 0 40px var(--neon-pink)';
    winOverlay.classList.add('active');
}

function showDrawScreen() {
    const winStone = document.getElementById('winStone');
    const winText = document.getElementById('winText');
    winStone.style.display = 'none';
    winText.textContent = '平局！';
    winStone.className = 'win-stone';
    winText.style.textShadow = '0 0 20px var(--neon-yellow), 0 0 40px var(--neon-yellow)';
    winOverlay.classList.add('active');
}

// ==================== 第九部分：胜负判断 ====================

// 检查在 (r, c) 位置落子的玩家是否获胜
// 从落子位置向四个方向延伸：横、竖、左斜、右斜
function checkWin(r, c, player) {
    const directions = [
        [0, 1],   // 横向
        [1, 0],   // 纵向
        [1, 1],   // 主对角线
        [1, -1]   // 副对角线
    ];
    
    for (const [dr, dc] of directions) {
        const line = [[r, c]];
        // 正方向延伸
        for (let i = 1; i < 5; i++) {
            const nr = r + dr * i;
            const nc = c + dc * i;
            if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && gameState.board[nr][nc] === player) {
                line.push([nr, nc]);
            } else {
                break;
            }
        }
        // 反方向延伸
        for (let i = 1; i < 5; i++) {
            const nr = r - dr * i;
            const nc = c - dc * i;
            if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && gameState.board[nr][nc] === player) {
                line.unshift([nr, nc]);
            } else {
                break;
            }
        }
        if (line.length >= 5) {
            return line;
        }
    }
    return null;
}

// ==================== 第十部分：悔棋功能 ====================

// 撤销上一步操作。人机对战模式下连续撤销两步（玩家+AI）
function undoMove() {
    if (gameState.moveHistory.length === 0 || gameState.gameOver) return;
    if (gameState.gameMode === 'ai') {
        if (gameState.moveHistory.length >= 2) {
            const aiMove = gameState.moveHistory.pop();
            gameState.board[aiMove.r][aiMove.c] = 0;
        }
    }
    const move = gameState.moveHistory.pop();
    gameState.board[move.r][move.c] = 0;
    gameState.currentPlayer = move.player;
    updateUI();
    drawBoard();
}

// ==================== 第十一部分：AI 算法 ====================

// AI 使用"启发式评估"算法：
// 1. 找出已有棋子周围的空位作为候选
// 2. 对每个候选位置，评估AI下在这里的得分和对手下在这里的得分
// 3. 选择综合分数最高的位置落子

function aiMove() {
    if (gameState.gameOver) return;
    const config = DIFFICULTY_CONFIG[gameState.difficulty];
    const bestMoves = getBestMoves(config.depth);
    let selectedMove;
    if (Math.random() < config.randomness && bestMoves.length > 1) {
        selectedMove = bestMoves[Math.floor(Math.random() * Math.min(3, bestMoves.length))];
    } else {
        selectedMove = bestMoves[0];
    }
    makeMove(selectedMove.r, selectedMove.c);
}

function getBestMoves(depth) {
    const moves = [];
    const candidates = getCandidateMoves();
    for (const [r, c] of candidates) {
        // 综合得分 = AI进攻得分 + 对手威胁得分 x 0.9（防守略弱于进攻）
        const score = evaluateMove(r, c, 2) + evaluateMove(r, c, 1) * 0.9;
        moves.push({ r, c, score });
    }
    moves.sort((a, b) => b.score - a.score);
    return moves;
}

function getCandidateMoves() {
    const candidates = new Set();
    const range = 2;
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (gameState.board[r][c] !== 0) {
                for (let dr = -range; dr <= range; dr++) {
                    for (let dc = -range; dc <= range; dc++) {
                        const nr = r + dr;
                        const nc = c + dc;
                        if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && gameState.board[nr][nc] === 0) {
                            candidates.add(`${nr},${nc}`);
                        }
                    }
                }
            }
        }
    }
    if (candidates.size === 0) {
        const center = Math.floor(BOARD_SIZE / 2);
        return [[center, center]];
    }
    return Array.from(candidates).map(s => s.split(',').map(Number));
}

function evaluateMove(r, c, player) {
    gameState.board[r][c] = player;
    let score = 0;
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (const [dr, dc] of directions) {
        const pattern = getPattern(r, c, dr, dc, player);
        score += scorePattern(pattern);
    }
    gameState.board[r][c] = 0;
    return score;
}

function getPattern(r, c, dr, dc, player) {
    let count = 1;
    let leftEmpty = 0;
    let rightEmpty = 0;
    let leftBlocked = false;
    let rightBlocked = false;
    // 正方向
    for (let i = 1; i < 5; i++) {
        const nr = r + dr * i;
        const nc = c + dc * i;
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) {
            rightBlocked = true;
            break;
        }
        if (gameState.board[nr][nc] === player) {
            count++;
        } else if (gameState.board[nr][nc] === 0) {
            rightEmpty++;
            break;
        } else {
            rightBlocked = true;
            break;
        }
    }
    // 反方向
    for (let i = 1; i < 5; i++) {
        const nr = r - dr * i;
        const nc = c - dc * i;
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) {
            leftBlocked = true;
            break;
        }
        if (gameState.board[nr][nc] === player) {
            count++;
        } else if (gameState.board[nr][nc] === 0) {
            leftEmpty++;
            break;
        } else {
            leftBlocked = true;
            break;
        }
    }
    return { count, leftEmpty, rightEmpty, leftBlocked, rightBlocked };
}

function scorePattern(p) {
    const openEnds = (p.leftEmpty > 0 ? 1 : 0) + (p.rightEmpty > 0 ? 1 : 0);
    if (p.count >= 5) return 100000;           // 连五
    if (p.count === 4 && openEnds === 2) return 10000;   // 活四
    if (p.count === 4 && openEnds === 1) return 1000;    // 冲四
    if (p.count === 3 && openEnds === 2) return 1000;    // 活三
    if (p.count === 3 && openEnds === 1) return 100;     // 眠三
    if (p.count === 2 && openEnds === 2) return 100;     // 活二
    if (p.count === 2 && openEnds === 1) return 10;      // 眠二
    return p.count * openEnds;
}

// ==================== 第十二部分：启动游戏 ====================

init();
