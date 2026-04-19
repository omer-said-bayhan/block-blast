(() => {
  "use strict";

  const BOARD_SIZE = 8;
  const LOCAL_KEY = "block-blast-state-v2";
  const COLORS = ["#4ea2ff", "#7f72ff", "#ff7fb8", "#57d8be", "#ffd166", "#f78c6b"];
  const SHAPES = [
    [[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [0, 1]],
    [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[0, 0], [1, 0], [2, 0], [0, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 1], [1, 1], [1, 0], [2, 0]]
  ];

  const ui = {
    menuScreen: document.getElementById("menuScreen"),
    gameScreen: document.getElementById("gameScreen"),
    board: document.getElementById("board"),
    pieces: document.getElementById("pieces"),
    scoreValue: document.getElementById("scoreValue"),
    bestValue: document.getElementById("bestValue"),
    menuBestScore: document.getElementById("menuBestScore"),
    menuLastScore: document.getElementById("menuLastScore"),
    startGameBtn: document.getElementById("startGameBtn"),
    restartBtn: document.getElementById("restartBtn"),
    menuBtn: document.getElementById("menuBtn"),
    floatingText: document.getElementById("floatingText"),
    dragPreview: document.getElementById("dragPreview"),
    gameOverOverlay: document.getElementById("gameOverOverlay"),
    gameOverText: document.getElementById("gameOverText"),
    playAgainBtn: document.getElementById("playAgainBtn"),
    goMenuBtn: document.getElementById("goMenuBtn")
  };

  const state = {
    board: new Array(BOARD_SIZE * BOARD_SIZE).fill(null),
    pieces: [],
    score: 0,
    bestScore: 0,
    lastScore: 0,
    isGameOver: false,
    drag: null
  };
  const PREVIEW_GAP = 4;
  const highlightedIndices = new Set();
  const boardMetrics = {
    left: 0,
    top: 0,
    pitchX: 0,
    pitchY: 0,
    width: 0,
    height: 0
  };

  const boardCells = [];

  function init() {
    loadPersistentData();
    buildBoard();
    updateBoardMetrics();
    attachEvents();
    updateMenuStats();
    showScreen("menu");
  }

  function loadPersistentData() {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      state.bestScore = Number(parsed.bestScore) || 0;
      state.lastScore = Number(parsed.lastScore) || 0;
    } catch (_) {
      state.bestScore = 0;
      state.lastScore = 0;
    }
  }

  function savePersistentData() {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ bestScore: state.bestScore, lastScore: state.lastScore }));
  }

  function buildBoard() {
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < BOARD_SIZE * BOARD_SIZE; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.index = i;
      fragment.appendChild(cell);
      boardCells.push(cell);
    }
    ui.board.appendChild(fragment);
  }

  function attachEvents() {
    ui.startGameBtn.addEventListener("click", startNewGame);
    ui.restartBtn.addEventListener("click", startNewGame);
    ui.playAgainBtn.addEventListener("click", startNewGame);
    ui.menuBtn.addEventListener("click", goMenu);
    ui.goMenuBtn.addEventListener("click", goMenu);

    ui.board.addEventListener("pointermove", (event) => {
      if (state.isGameOver || !state.drag?.piece) return;
      updateDropTarget(event.clientX, event.clientY);
    });

    ui.board.addEventListener("mouseleave", clearHighlights);
    window.addEventListener("resize", updateBoardMetrics);
  }

  function showScreen(name) {
    const isMenu = name === "menu";
    ui.menuScreen.classList.toggle("active", isMenu);
    ui.gameScreen.classList.toggle("active", !isMenu);
  }

  function startNewGame() {
    state.board.fill(null);
    state.score = 0;
    state.isGameOver = false;
    state.drag = null;
    ui.gameOverOverlay.classList.remove("active");
    hideDragPreview();
    clearHighlights();
    refillPieces();
    render();
    updateBoardMetrics();
    showScreen("game");
  }

  function goMenu() {
    state.lastScore = state.score;
    if (state.score > state.bestScore) state.bestScore = state.score;
    savePersistentData();
    updateMenuStats();
    showScreen("menu");
  }

  function updateMenuStats() {
    ui.menuBestScore.textContent = String(state.bestScore);
    ui.menuLastScore.textContent = String(state.lastScore);
  }

  function refillPieces() {
    state.pieces = Array.from({ length: 3 }, () => createPiece());
  }

  function createPiece() {
    const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    return { id: crypto.randomUUID(), shape, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
  }

  function render() {
    renderBoard();
    renderPieces();
    ui.scoreValue.textContent = String(state.score);
    ui.bestValue.textContent = String(state.bestScore);
  }

  function renderBoard() {
    for (let i = 0; i < boardCells.length; i++) {
      const cell = boardCells[i];
      const color = state.board[i];
      const filled = color !== null;
      cell.classList.toggle("filled", filled);
      cell.style.background = filled ? `linear-gradient(140deg, ${color}, ${darken(color, 0.18)})` : "";
    }
  }

  function renderPieces() {
    ui.pieces.innerHTML = "";
    const fragment = document.createDocumentFragment();

    for (const piece of state.pieces) {
      const pieceEl = document.createElement("div");
      pieceEl.className = "piece";
      pieceEl.dataset.id = piece.id;
      pieceEl.addEventListener("pointerdown", (event) => startDrag(event, piece));

      const layout = getPieceLayout(piece.shape);
      pieceEl.style.gridTemplateColumns = `repeat(${layout.width}, 18px)`;

      const cellMap = new Set(piece.shape.map(([x, y]) => `${x},${y}`));
      for (let y = 0; y < layout.height; y++) {
        for (let x = 0; x < layout.width; x++) {
          const cell = document.createElement("div");
          cell.className = "piece-cell";
          if (cellMap.has(`${x},${y}`)) {
            cell.classList.add("active");
            cell.style.background = `linear-gradient(145deg, ${piece.color}, ${darken(piece.color, 0.16)})`;
          }
          pieceEl.appendChild(cell);
        }
      }

      fragment.appendChild(pieceEl);
    }
    ui.pieces.appendChild(fragment);
  }

  function getPieceLayout(shape) {
    let maxX = 0;
    let maxY = 0;
    for (const [x, y] of shape) {
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return { width: maxX + 1, height: maxY + 1 };
  }

  function tryPlacePiece(piece, targetIndex) {
    const placement = getPlacementIndices(targetIndex, piece.shape);
    if (!placement) return;

    for (const idx of placement) {
      state.board[idx] = piece.color;
      boardCells[idx].classList.remove("placed");
    }
    renderBoard();

    requestAnimationFrame(() => {
      for (const idx of placement) boardCells[idx].classList.add("placed");
    });
    setTimeout(() => {
      for (const idx of placement) boardCells[idx].classList.remove("placed");
    }, 260);

    state.score += placement.length * 5;
    flashScore(`+${placement.length * 5}`);
    state.pieces = state.pieces.filter((item) => item.id !== piece.id);
    if (state.score > state.bestScore) state.bestScore = state.score;

    const cleared = clearCompletedLines();
    if (cleared > 0) {
      const bonus = cleared * 40;
      state.score += bonus;
      flashScore(`+${bonus} combo`);
    }

    if (state.pieces.length === 0) refillPieces();
    render();
    evaluateGameOver();
  }

  function startDrag(event, piece) {
    if (state.isGameOver) return;
    event.preventDefault();
    const pieceEl = event.currentTarget;
    updateBoardMetrics();
    pieceEl.classList.add("dragging");
    pieceEl.setPointerCapture(event.pointerId);

    const activeCells = pieceEl.querySelectorAll(".piece-cell.active");
    const pieceRect = pieceEl.getBoundingClientRect();
    const cellSize = activeCells.length
      ? activeCells[0].getBoundingClientRect().width
      : 18;

    let minLeft = Number.POSITIVE_INFINITY;
    let minTop = Number.POSITIVE_INFINITY;
    for (const cell of activeCells) {
      const rect = cell.getBoundingClientRect();
      minLeft = Math.min(minLeft, rect.left - pieceRect.left);
      minTop = Math.min(minTop, rect.top - pieceRect.top);
    }
    if (!Number.isFinite(minLeft)) minLeft = 0;
    if (!Number.isFinite(minTop)) minTop = 0;

    showDragPreview(piece, cellSize);
    const previewRect = ui.dragPreview.getBoundingClientRect();

    state.drag = {
      piece,
      pointerId: event.pointerId,
      offsetX: Math.min(Math.max(0, event.clientX - (pieceRect.left + minLeft)), Math.max(0, previewRect.width - 1)),
      offsetY: Math.min(Math.max(0, event.clientY - (pieceRect.top + minTop)), Math.max(0, previewRect.height - 1))
    };
    state.drag.grabCellX = Math.floor(state.drag.offsetX / (cellSize + PREVIEW_GAP));
    state.drag.grabCellY = Math.floor(state.drag.offsetY / (cellSize + PREVIEW_GAP));
    state.drag.lastAnchorIndex = null;

    moveDragPreview(event.clientX, event.clientY);
    updateDropTarget(event.clientX, event.clientY);

    pieceEl.addEventListener("pointermove", onDragMove);
    pieceEl.addEventListener("pointerup", onDragEnd);
    pieceEl.addEventListener("pointercancel", onDragEnd);
  }

  function onDragMove(event) {
    if (!state.drag?.piece || event.pointerId !== state.drag.pointerId) return;
    moveDragPreview(event.clientX, event.clientY);
    updateDropTarget(event.clientX, event.clientY);
  }

  function onDragEnd(event) {
    const pieceEl = event.currentTarget;
    pieceEl.classList.remove("dragging");
    pieceEl.releasePointerCapture(event.pointerId);
    pieceEl.removeEventListener("pointermove", onDragMove);
    pieceEl.removeEventListener("pointerup", onDragEnd);
    pieceEl.removeEventListener("pointercancel", onDragEnd);

    if (!state.drag?.piece || event.pointerId !== state.drag.pointerId) return;
    const dropIndex = getDropAnchorIndex(event.clientX, event.clientY);
    const droppedPiece = state.drag.piece;
    state.drag = null;
    hideDragPreview();
    clearHighlights();
    if (dropIndex === null) return;
    tryPlacePiece(droppedPiece, dropIndex);
  }

  function updateBoardMetrics() {
    const boardRect = ui.board.getBoundingClientRect();
    const firstCell = boardCells[0];
    const secondCell = boardCells[1];
    if (!firstCell) return;

    const firstRect = firstCell.getBoundingClientRect();
    const secondRect = secondCell?.getBoundingClientRect();
    const pitchX = secondRect ? (secondRect.left - firstRect.left) : firstRect.width;

    boardMetrics.left = boardRect.left;
    boardMetrics.top = boardRect.top;
    boardMetrics.width = boardRect.width;
    boardMetrics.height = boardRect.height;
    boardMetrics.pitchX = pitchX;
    boardMetrics.pitchY = pitchX;
  }

  function getDropCellIndex(clientX, clientY) {
    if (!boardMetrics.pitchX || !boardMetrics.pitchY) updateBoardMetrics();
    const localX = clientX - boardMetrics.left;
    const localY = clientY - boardMetrics.top;
    if (localX < 0 || localY < 0 || localX >= boardMetrics.width || localY >= boardMetrics.height) return null;

    const col = Math.floor(localX / boardMetrics.pitchX);
    const row = Math.floor(localY / boardMetrics.pitchY);
    if (col < 0 || row < 0 || col >= BOARD_SIZE || row >= BOARD_SIZE) return null;
    return row * BOARD_SIZE + col;
  }

  function getDropAnchorIndex(clientX, clientY) {
    const hoverIndex = getDropCellIndex(clientX, clientY);
    if (hoverIndex === null || !state.drag) return null;
    const hoverX = hoverIndex % BOARD_SIZE;
    const hoverY = Math.floor(hoverIndex / BOARD_SIZE);
    const anchorX = hoverX - (state.drag.grabCellX ?? 0);
    const anchorY = hoverY - (state.drag.grabCellY ?? 0);
    if (anchorX < 0 || anchorY < 0 || anchorX >= BOARD_SIZE || anchorY >= BOARD_SIZE) return null;
    return anchorY * BOARD_SIZE + anchorX;
  }

  function updateDropTarget(clientX, clientY) {
    const anchorIndex = getDropAnchorIndex(clientX, clientY);
    if (!state.drag?.piece || anchorIndex === null) {
      clearHighlights();
      if (state.drag) state.drag.lastAnchorIndex = null;
      return;
    }
    if (state.drag.lastAnchorIndex === anchorIndex) return;
    state.drag.lastAnchorIndex = anchorIndex;
    highlightPlacement(anchorIndex, state.drag.piece);
  }

  function showDragPreview(piece, cellSize) {
    ui.dragPreview.innerHTML = "";
    const layout = getPieceLayout(piece.shape);
    ui.dragPreview.style.gridTemplateColumns = `repeat(${layout.width}, ${cellSize}px)`;
    ui.dragPreview.style.gap = `${PREVIEW_GAP}px`;

    const cellMap = new Set(piece.shape.map(([dx, dy]) => `${dx},${dy}`));
    for (let py = 0; py < layout.height; py++) {
      for (let px = 0; px < layout.width; px++) {
        const node = document.createElement("div");
        node.className = "piece-cell";
        node.style.width = `${cellSize}px`;
        node.style.height = `${cellSize}px`;
        if (cellMap.has(`${px},${py}`)) {
          node.classList.add("active");
          node.style.background = `linear-gradient(145deg, ${piece.color}, ${darken(piece.color, 0.16)})`;
        }
        ui.dragPreview.appendChild(node);
      }
    }
    ui.dragPreview.classList.add("show");
  }

  function moveDragPreview(x, y) {
    ui.dragPreview.style.left = `${x - (state.drag?.offsetX ?? 0)}px`;
    ui.dragPreview.style.top = `${y - (state.drag?.offsetY ?? 0)}px`;
  }

  function hideDragPreview() {
    ui.dragPreview.classList.remove("show");
    ui.dragPreview.innerHTML = "";
  }

  function getPlacementIndices(targetIndex, shape) {
    const baseX = targetIndex % BOARD_SIZE;
    const baseY = Math.floor(targetIndex / BOARD_SIZE);
    const indices = [];

    for (const [dx, dy] of shape) {
      const x = baseX + dx;
      const y = baseY + dy;
      if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return null;
      const idx = y * BOARD_SIZE + x;
      if (state.board[idx] !== null) return null;
      indices.push(idx);
    }
    return indices;
  }

  function clearCompletedLines() {
    const rowsToClear = [];
    const colsToClear = [];

    for (let row = 0; row < BOARD_SIZE; row++) {
      let full = true;
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (state.board[row * BOARD_SIZE + col] === null) { full = false; break; }
      }
      if (full) rowsToClear.push(row);
    }

    for (let col = 0; col < BOARD_SIZE; col++) {
      let full = true;
      for (let row = 0; row < BOARD_SIZE; row++) {
        if (state.board[row * BOARD_SIZE + col] === null) { full = false; break; }
      }
      if (full) colsToClear.push(col);
    }

    if (!rowsToClear.length && !colsToClear.length) return 0;

    const toClear = new Set();
    for (const row of rowsToClear) for (let col = 0; col < BOARD_SIZE; col++) toClear.add(row * BOARD_SIZE + col);
    for (const col of colsToClear) for (let row = 0; row < BOARD_SIZE; row++) toClear.add(row * BOARD_SIZE + col);

    for (const idx of toClear) boardCells[idx].classList.add("clearing");

    requestAnimationFrame(() => {
      setTimeout(() => {
        for (const idx of toClear) {
          state.board[idx] = null;
          boardCells[idx].classList.remove("clearing");
        }
        renderBoard();
      }, 210);
    });

    return rowsToClear.length + colsToClear.length;
  }

  function evaluateGameOver() {
    const hasMove = state.pieces.some((piece) => canPlacePieceAnywhere(piece.shape));
    if (hasMove) return;

    state.isGameOver = true;
    state.lastScore = state.score;
    if (state.score > state.bestScore) state.bestScore = state.score;
    savePersistentData();
    updateMenuStats();
    ui.gameOverText.textContent = `Skorun: ${state.score}`;
    ui.gameOverOverlay.classList.add("active");
  }

  function canPlacePieceAnywhere(shape) {
    for (let i = 0; i < state.board.length; i++) {
      if (state.board[i] !== null) continue;
      if (getPlacementIndices(i, shape)) return true;
    }
    return false;
  }

  function highlightPlacement(targetIndex, piece) {
    const placement = getPlacementIndices(targetIndex, piece.shape);
    if (!placement) {
      clearHighlights();
      return;
    }
    const nextHighlighted = new Set(placement);
    const imminentClear = getImminentClearIndices(placement);
    for (const idx of imminentClear) nextHighlighted.add(idx);
    applyHighlights(nextHighlighted, new Set(imminentClear));
  }

  function clearHighlights() {
    if (highlightedIndices.size === 0) return;
    for (const idx of highlightedIndices) {
      boardCells[idx].classList.remove("highlight");
      boardCells[idx].classList.remove("imminent-clear");
    }
    highlightedIndices.clear();
  }

  function applyHighlights(nextHighlighted, imminentSet) {
    for (const idx of highlightedIndices) {
      if (!nextHighlighted.has(idx)) {
        boardCells[idx].classList.remove("highlight");
        boardCells[idx].classList.remove("imminent-clear");
      }
    }
    for (const idx of nextHighlighted) {
      if (!highlightedIndices.has(idx)) {
        boardCells[idx].classList.add("highlight");
      }
      boardCells[idx].classList.toggle("imminent-clear", imminentSet.has(idx));
    }
    highlightedIndices.clear();
    for (const idx of nextHighlighted) highlightedIndices.add(idx);
  }

  function getImminentClearIndices(placement) {
    const previewSet = new Set(placement);
    const rowsToClear = [];
    const colsToClear = [];

    for (let row = 0; row < BOARD_SIZE; row++) {
      let full = true;
      for (let col = 0; col < BOARD_SIZE; col++) {
        const idx = row * BOARD_SIZE + col;
        if (state.board[idx] === null && !previewSet.has(idx)) {
          full = false;
          break;
        }
      }
      if (full) rowsToClear.push(row);
    }

    for (let col = 0; col < BOARD_SIZE; col++) {
      let full = true;
      for (let row = 0; row < BOARD_SIZE; row++) {
        const idx = row * BOARD_SIZE + col;
        if (state.board[idx] === null && !previewSet.has(idx)) {
          full = false;
          break;
        }
      }
      if (full) colsToClear.push(col);
    }

    const indices = new Set();
    for (const row of rowsToClear) {
      for (let col = 0; col < BOARD_SIZE; col++) indices.add(row * BOARD_SIZE + col);
    }
    for (const col of colsToClear) {
      for (let row = 0; row < BOARD_SIZE; row++) indices.add(row * BOARD_SIZE + col);
    }

    return indices;
  }

  function flashScore(text) {
    ui.floatingText.textContent = text;
    ui.floatingText.classList.remove("show");
    void ui.floatingText.offsetWidth;
    ui.floatingText.classList.add("show");
  }

  function darken(hex, amount) {
    const value = hex.replace("#", "");
    const num = Number.parseInt(value, 16);
    let r = (num >> 16) & 255;
    let g = (num >> 8) & 255;
    let b = num & 255;
    r = Math.max(0, Math.floor(r * (1 - amount)));
    g = Math.max(0, Math.floor(g * (1 - amount)));
    b = Math.max(0, Math.floor(b * (1 - amount)));
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
  }

  init();
})();
