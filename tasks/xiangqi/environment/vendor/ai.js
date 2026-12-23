// Adapted from shibing624/chinese-chess-ai 7313acf, Apache-2.0.
// Classic script export; ai.js retains evaluation only. See LICENSE.
// AI 对弈模块 - 极小化极大算法 + Alpha-Beta剪枝

/**
 * 象棋 AI 类 - 使用极小化极大算法 + Alpha-Beta剪枝
 *
 * 算法说明：
 * 1. 极小化极大算法：假设对手总是选择对自己最有利的走法
 * 2. Alpha-Beta剪枝：通过剪枝减少搜索节点，提高效率
 * 3. 搜索深度：默认4层（可调整到6层）
 * 4. 评估函数：综合考虑棋子价值、位置价值、机动性、控制力等因素
 */
globalThis.ChessAI = class ChessAI {
    constructor(chess) {
        this.chess = chess;
        this.maxDepth = 5; // 搜索深度（4-6层效果较好）
        this.thinkingTime = 1000; // 思考时间（毫秒）
        this.nodesSearched = 0; // 搜索节点数统计
        this.pruneCount = 0; // 剪枝次数统计

        // 棋子基础价值表（参考专业象棋引擎）
        this.pieceValues = {
            'K': 10000, 'k': 10000,  // 将/帅（无价）
            'R': 1000, 'r': 1000,    // 车（最强子力）
            'C': 550, 'c': 550,      // 炮（中局强力）
            'N': 400, 'n': 400,      // 马（灵活机动）
            'B': 250, 'b': 250,      // 相/象（防守）
            'A': 250, 'a': 250,      // 士/仕（防守）
            'P': 150, 'p': 150       // 兵/卒（过河后价值提升）
        };

        // 位置价值表 - 车（控制要道）
        this.rookPositionValue = [
            [206, 208, 207, 213, 214, 213, 207, 208, 206],
            [206, 212, 209, 216, 233, 216, 209, 212, 206],
            [206, 208, 207, 214, 216, 214, 207, 208, 206],
            [206, 213, 213, 216, 216, 216, 213, 213, 206],
            [208, 211, 211, 214, 215, 214, 211, 211, 208],
            [208, 212, 212, 214, 215, 214, 212, 212, 208],
            [204, 209, 204, 212, 214, 212, 204, 209, 204],
            [198, 208, 204, 212, 212, 212, 204, 208, 198],
            [200, 208, 206, 212, 200, 212, 206, 208, 200],
            [194, 206, 204, 212, 200, 212, 204, 206, 194]
        ];

        // 位置价值表 - 炮（中路优势）
        this.cannonPositionValue = [
            [100, 100,  96, 91,  90,  91,  96, 100, 100],
            [ 98,  98,  96, 92,  89,  92,  96,  98,  98],
            [ 97,  97,  96, 91,  92,  91,  96,  97,  97],
            [ 96,  99,  99, 98, 100,  98,  99,  99,  96],
            [ 96,  96,  96, 96, 100,  96,  96,  96,  96],
            [ 95,  96,  99, 96, 100,  96,  99,  96,  95],
            [ 96,  96,  96, 96,  96,  96,  96,  96,  96],
            [ 97,  96, 100, 99, 101,  99, 100,  96,  97],
            [ 96,  97,  98, 98,  98,  98,  98,  97,  96],
            [ 96,  96,  97, 99,  99,  99,  97,  96,  96]
        ];

        // 位置价值表 - 马（中心控制）
        this.knightPositionValue = [
            [ 90,  90,  90,  96,  90,  96,  90,  90,  90],
            [ 90,  96, 103,  97,  94,  97, 103,  96,  90],
            [ 92,  98,  99, 103,  99, 103,  99,  98,  92],
            [ 93, 108, 100, 107, 100, 107, 100, 108,  93],
            [ 90, 100,  99, 103, 104, 103,  99, 100,  90],
            [ 90,  98, 101, 102, 103, 102, 101,  98,  90],
            [ 92,  94,  98,  95,  98,  95,  98,  94,  92],
            [ 93,  92,  94,  95,  92,  95,  94,  92,  93],
            [ 85,  90,  92,  93,  78,  93,  92,  90,  85],
            [ 88,  85,  90,  88,  90,  88,  90,  85,  88]
        ];

        // 位置价值表 - 兵/卒（过河后价值大增）
        this.pawnPositionValue = [
            [  9,   9,   9,  11,  13,  11,   9,   9,   9],
            [ 19,  24,  34,  42,  44,  42,  34,  24,  19],
            [ 19,  24,  32,  37,  37,  37,  32,  24,  19],
            [ 19,  23,  27,  29,  30,  29,  27,  23,  19],
            [ 14,  18,  20,  27,  29,  27,  20,  18,  14],
            [  7,   0,  13,   0,  16,   0,  13,   0,   7],
            [  7,   0,   7,   0,  15,   0,   7,   0,   7],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0]
        ];

        // 位置价值表 - 将/帅（九宫格内安全）
        this.kingPositionValue = [
            [  0,   0,   0,   8,   8,   8,   0,   0,   0],
            [  0,   0,   0,   9,   9,   9,   0,   0,   0],
            [  0,   0,   0,  10,  10,  10,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,  -1,  -1,  -1,   0,   0,   0],
            [  0,   0,   0,  -2,  -2,  -2,   0,   0,   0],
            [  0,   0,   0,  -3,  -3,  -3,   0,   0,   0]
        ];

        // 位置价值表 - 士/仕（九宫格防守）
        this.advisorPositionValue = [
            [  0,   0,   0,  20,   0,  20,   0,   0,   0],
            [  0,   0,   0,   0,  23,   0,   0,   0,   0],
            [  0,   0,   0,  20,   0,  20,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,   0,  20,   0,  20,   0,   0,   0],
            [  0,   0,   0,   0,  23,   0,   0,   0,   0],
            [  0,   0,   0,  20,   0,  20,   0,   0,   0]
        ];

        // 位置价值表 - 相/象（防守要位）
        this.bishopPositionValue = [
            [  0,   0,  20,   0,   0,   0,  20,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [ 18,   0,   0,  20,  23,  20,   0,   0,  18],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,  20,   0,   0,   0,  20,   0,   0],
            [  0,   0,  20,   0,   0,   0,  20,   0,   0],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [ 18,   0,   0,  20,  23,  20,   0,   0,  18],
            [  0,   0,   0,   0,   0,   0,   0,   0,   0],
            [  0,   0,  20,   0,   0,   0,  20,   0,   0]
        ];
    }

    evaluateMaterial() {
        let score = 0;
        const currentPlayer = this.chess.currentPlayer;

        // 遍历棋盘上的所有棋子
        for (let y = 0; y < 10; y++) {
            for (let x = 0; x < 9; x++) {
                const piece = this.chess.getPiece(x, y);

                if (piece) {
                    const pieceScore = this.evaluatePiece(piece, x, y);

                    // 判断是否为当前玩家的棋子
                    const isCurrentPlayer = this.chess.isCurrentPlayerPiece(piece);

                    if (isCurrentPlayer) {
                        score += pieceScore;
                    } else {
                        score -= pieceScore;
                    }
                }
            }
        }

        return score;
    }

    /**
     * 评估单个棋子的价值（基础价值 + 位置价值）
     */
    evaluatePiece(piece, x, y) {
        const pieceType = piece.toUpperCase();
        const isRed = this.chess.isRed(piece);

        // 基础价值
        let value = this.pieceValues[piece] || 0;

        // 位置价值
        let posValue = 0;
        const posY = isRed ? (9 - y) : y; // 红方需要翻转Y坐标

        switch (pieceType) {
            case 'R':
                posValue = this.rookPositionValue[posY][x];
                break;
            case 'C':
                posValue = this.cannonPositionValue[posY][x];
                break;
            case 'N':
                posValue = this.knightPositionValue[posY][x];
                break;
            case 'P':
                posValue = this.pawnPositionValue[posY][x];
                // 过河兵价值提升
                if ((isRed && y < 5) || (!isRed && y > 4)) {
                    posValue += 50;
                }
                break;
            case 'K':
                posValue = this.kingPositionValue[posY][x];
                break;
            case 'A':
                posValue = this.advisorPositionValue[posY][x];
                break;
            case 'B':
                posValue = this.bishopPositionValue[posY][x];
                break;
        }

        return value + posValue;
    }

};
