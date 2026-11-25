(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.TetrisGame = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
    var SHAPES = {
        I: [[1, 1, 1, 1]],
        J: [[1, 0, 0], [1, 1, 1]],
        L: [[0, 0, 1], [1, 1, 1]],
        O: [[1, 1], [1, 1]],
        S: [[0, 1, 1], [1, 1, 0]],
        T: [[0, 1, 0], [1, 1, 1]],
        Z: [[1, 1, 0], [0, 1, 1]]
    };
    var SPEEDS = [900, 800, 700, 600, 500, 420, 340, 270, 210, 160];
    var LINE_POINTS = [0, 100, 300, 500, 800];

    function copyMatrix(matrix) {
        return matrix.map(function (row) { return row.slice(); });
    }

    function rotateClockwise(matrix) {
        var height = matrix.length;
        var width = matrix[0].length;
        var rotated = [];
        for (var x = 0; x < width; x++) {
            var row = [];
            for (var y = height - 1; y >= 0; y--) row.push(matrix[y][x]);
            rotated.push(row);
        }
        return rotated;
    }

    function emptyBoard(columns, rows) {
        var board = [];
        for (var y = 0; y < rows; y++) {
            var row = [];
            for (var x = 0; x < columns; x++) row.push('');
            board.push(row);
        }
        return board;
    }

    function TetrisGame(columns, rows, random) {
        this.columns = columns || 10;
        this.rows = rows || 20;
        this.random = random || Math.random;
        this.best = 0;
        this.bag = [];
        this.reset();
    }

    TetrisGame.prototype.shuffleBag = function () {
        this.bag = TYPES.slice();
        for (var index = this.bag.length - 1; index > 0; index--) {
            var target = Math.min(index, Math.floor(this.random() * (index + 1)));
            var value = this.bag[index];
            this.bag[index] = this.bag[target];
            this.bag[target] = value;
        }
    };

    TetrisGame.prototype.takeType = function () {
        if (!this.bag.length) this.shuffleBag();
        return this.bag.pop();
    };

    TetrisGame.prototype.createPiece = function (type) {
        var matrix = copyMatrix(SHAPES[type]);
        return {
            type: type,
            matrix: matrix,
            x: Math.floor((this.columns - matrix[0].length) / 2),
            y: 0
        };
    };

    TetrisGame.prototype.reset = function () {
        this.board = emptyBoard(this.columns, this.rows);
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.phase = 'ready';
        this.bag = [];
        this.current = this.createPiece(this.takeType());
        this.nextType = this.takeType();
    };

    TetrisGame.prototype.speed = function () {
        return SPEEDS[this.level - 1];
    };

    TetrisGame.prototype.collides = function (piece, offsetX, offsetY, matrix) {
        matrix = matrix || piece.matrix;
        offsetX = offsetX || 0;
        offsetY = offsetY || 0;
        for (var y = 0; y < matrix.length; y++) {
            for (var x = 0; x < matrix[y].length; x++) {
                if (!matrix[y][x]) continue;
                var boardX = piece.x + x + offsetX;
                var boardY = piece.y + y + offsetY;
                if (boardX < 0 || boardX >= this.columns || boardY >= this.rows) return true;
                if (boardY >= 0 && this.board[boardY][boardX]) return true;
            }
        }
        return false;
    };

    TetrisGame.prototype.move = function (x, y) {
        if (this.phase !== 'running' || this.collides(this.current, x, y)) return false;
        this.current.x += x;
        this.current.y += y;
        return true;
    };

    TetrisGame.prototype.rotate = function () {
        if (this.phase !== 'running' || this.current.type === 'O') return false;
        var matrix = rotateClockwise(this.current.matrix);
        var kicks = [
            {x: 0, y: 0}, {x: -1, y: 0}, {x: 1, y: 0},
            {x: -2, y: 0}, {x: 2, y: 0}, {x: 0, y: -1}
        ];
        for (var index = 0; index < kicks.length; index++) {
            var kick = kicks[index];
            if (!this.collides(this.current, kick.x, kick.y, matrix)) {
                this.current.matrix = matrix;
                this.current.x += kick.x;
                this.current.y += kick.y;
                return true;
            }
        }
        return false;
    };

    TetrisGame.prototype.ghostY = function () {
        var distance = 0;
        while (!this.collides(this.current, 0, distance + 1)) distance++;
        return this.current.y + distance;
    };

    TetrisGame.prototype.clearLines = function () {
        var remaining = this.board.filter(function (row) {
            return !row.every(function (cell) { return !!cell; });
        });
        var cleared = this.rows - remaining.length;
        while (remaining.length < this.rows) {
            remaining.unshift(Array(this.columns).fill(''));
        }
        this.board = remaining;
        return cleared;
    };

    TetrisGame.prototype.lock = function () {
        var piece = this.current;
        for (var y = 0; y < piece.matrix.length; y++) {
            for (var x = 0; x < piece.matrix[y].length; x++) {
                if (!piece.matrix[y][x]) continue;
                var boardY = piece.y + y;
                if (boardY < 0) {
                    this.phase = 'gameover';
                    return;
                }
                this.board[boardY][piece.x + x] = piece.type;
            }
        }
        var cleared = this.clearLines();
        if (cleared) {
            this.score += LINE_POINTS[cleared] * this.level;
            this.lines += cleared;
            this.level = Math.min(10, Math.floor(this.lines / 10) + 1);
        }
        this.best = Math.max(this.best, this.score);
        this.current = this.createPiece(this.nextType);
        this.nextType = this.takeType();
        if (this.collides(this.current, 0, 0)) this.phase = 'gameover';
    };

    TetrisGame.prototype.step = function () {
        if (this.phase !== 'running') return false;
        if (!this.move(0, 1)) this.lock();
        return true;
    };

    TetrisGame.prototype.softDrop = function () {
        if (!this.move(0, 1)) return false;
        this.score += 1;
        this.best = Math.max(this.best, this.score);
        return true;
    };

    TetrisGame.prototype.hardDrop = function () {
        if (this.phase !== 'running') return false;
        var distance = 0;
        while (this.move(0, 1)) distance++;
        this.score += distance * 2;
        this.best = Math.max(this.best, this.score);
        this.lock();
        return true;
    };

    TetrisGame.prototype.start = function () {
        if (this.phase === 'gameover') this.reset();
        if (this.phase === 'ready' || this.phase === 'paused') this.phase = 'running';
    };

    TetrisGame.prototype.pause = function () {
        if (this.phase === 'running') this.phase = 'paused';
    };

    TetrisGame.prototype.toggle = function () {
        if (this.phase === 'running') this.phase = 'paused';
        else this.start();
    };

    TetrisGame.TYPES = TYPES.slice();
    TetrisGame.SHAPES = SHAPES;
    TetrisGame.SPEEDS = SPEEDS.slice();
    return TetrisGame;
}));
